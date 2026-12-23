import { appConfig } from "../config";
import { appLogger } from "../lib/logger";
import { createPublicClient, supabaseAdmin } from "../lib/supabase";
import type * as schemas from "../schemas/auth";
import { ApiError } from "../utils/api-error";
import {
	checkPasswordComplexity,
	checkPwnedPassword,
} from "../utils/passwords";
import { getProfileById, updateProfile, upsertProfile } from "./profiles";

const isUuid = (value: string) =>
	/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
		value,
	);

export const ensureProfile = async (userId: unknown, name: unknown) => {
	if (typeof userId !== "string") {
		throw new Error(
			`Supabase user id must be a string; received ${Object.prototype.toString.call(
				userId,
			)}`,
		);
	}
	const normalizedId = userId.trim();
	if (!isUuid(normalizedId)) {
		throw new Error(`Supabase user id is not a UUID: ${normalizedId}`);
	}
	const safeName =
		typeof name === "string" && name.trim().length > 0 ? name : "User";

	appLogger.log(`syncing profile id=${normalizedId}`, "Auth");

	return upsertProfile(normalizedId, safeName);
};

export const logSupabaseAuthResult = (
	action: string,
	result: {
		error?: { message: string; name?: string } | null;
		userId?: string;
	},
) => {
	if (appConfig.nodeEnv === "production") return;
	const errorLabel = result.error ? `${result.error.name ?? "Error"}` : "none";
	appLogger.log(
		`supabase ${action} result userId=${result.userId ?? "none"} error=${errorLabel}`,
		"Auth",
	);
};

async function recommendations(password: string) {
	const passwordRecommendations: string[] = [];
	const complexity = checkPasswordComplexity(password);
	if (!complexity.ok) {
		passwordRecommendations.push(...complexity.errors);
	}

	if (appConfig.signupPwnedChecks) {
		try {
			const pwned = await checkPwnedPassword(password);
			if (pwned.compromised) {
				passwordRecommendations.push("avoid known breached passwords");
			}
		} catch {
			// Best-effort recommendation only.
		}
	}
	return passwordRecommendations;
}

export async function forgotPassword(
	body: typeof schemas.forgotPasswordSchema.static,
) {
	const { error } = await createPublicClient().auth.resetPasswordForEmail(
		body.email,
		appConfig.passwordResetRedirectUrl
			? { redirectTo: appConfig.passwordResetRedirectUrl }
			: undefined,
	);

	if (error) {
		throw new ApiError(400, "failed to send reset email");
	}

	return { sent: true };
}

export async function resetPassword(
	body: typeof schemas.resetPasswordSchema.static,
) {
	const client = createPublicClient();
	const { data, error } = await client.auth.verifyOtp({
		type: "recovery",
		token_hash: body.tokenHash,
	});
	if (error || !data.session)
		throw new ApiError(401, "invalid or expired recovery token");
	try {
		const { error: updateError } = await client.auth.updateUser({
			password: body.password,
		});
		if (updateError) throw new ApiError(400, "failed to reset password");
	} finally {
		await client.auth.signOut({ scope: "local" });
	}
	return {
		userId: data.session.user.id,
		passwordRecommendations: await recommendations(body.password),
	};
}

export async function login(body: typeof schemas.loginSchema.static) {
	const { data, error } = await createPublicClient().auth.signInWithPassword({
		email: body.email,
		password: body.password,
	});

	logSupabaseAuthResult("login", {
		error: error ?? null,
		userId: data.user?.id,
	});

	if (error || !data.user) {
		throw new ApiError(401, "invalid credentials");
	}

	let profile: Awaited<ReturnType<typeof ensureProfile>>;
	try {
		profile = await ensureProfile(
			data.user.id,
			data.user.user_metadata?.name ?? data.user.email ?? "User",
		);
	} catch {
		appLogger.error(`profile upsert failed`, "Auth");
		throw new ApiError(500, "failed to sync profile");
	}

	if (profile.banned) {
		throw new ApiError(403, "user is banned");
	}

	return {
		accessToken: data.session?.access_token ?? null,
		refreshToken: data.session?.refresh_token ?? null,
		user: data.user,
		profile,
	};
}

export async function signup(body: typeof schemas.signupSchema.static) {
	const passwordRecommendations = await recommendations(body.password);

	const { data, error } = await createPublicClient().auth.signUp({
		email: body.email,
		password: body.password,
		options: {
			data: { name: body.name },
			emailRedirectTo: appConfig.magicLinkRedirectUrl,
		},
	});

	logSupabaseAuthResult("signup", {
		error: error ?? null,
		userId: data.user?.id,
	});

	if (error || !data.user || data.user.identities?.length === 0) {
		throw new ApiError(400, "unable to sign up");
	}

	let profile: Awaited<ReturnType<typeof ensureProfile>>;
	try {
		profile = await ensureProfile(data.user.id, body.name);
	} catch {
		appLogger.error(`profile upsert failed`, "Auth");
		throw new ApiError(500, "failed to sync profile");
	}

	return {
		user: data.user,
		session: data.session ?? null,
		accessToken: data.session?.access_token ?? null,
		refreshToken: data.session?.refresh_token ?? null,
		profile,
		passwordRecommendations,
	};
}

export async function magicLink(body: typeof schemas.magicLinkSchema.static) {
	const { error } = await createPublicClient().auth.signInWithOtp({
		email: body.email,
		options: appConfig.magicLinkRedirectUrl
			? { emailRedirectTo: appConfig.magicLinkRedirectUrl }
			: undefined,
	});

	if (error) {
		throw new ApiError(400, "failed to send magic link");
	}

	return { sent: true };
}

export async function refresh(body: typeof schemas.refreshSchema.static) {
	const { data, error } = await createPublicClient().auth.refreshSession({
		refresh_token: body.refreshToken,
	});
	if (error || !data.session) throw new ApiError(401, "invalid refresh token");
	const profile = await getProfileById(data.session.user.id);
	if (profile?.banned) throw new ApiError(403, "user is banned");
	return {
		userId: data.session.user.id,
		accessToken: data.session.access_token,
		refreshToken: data.session.refresh_token,
	};
}

export async function editProfile(
	body: typeof schemas.updateProfileSchema.static,
	userId: string,
) {
	if (body.name || body.avatarUrl) {
		const userMetadata: Record<string, string> = {};
		if (body.name) userMetadata.name = body.name;
		if (body.avatarUrl) userMetadata.avatar_url = body.avatarUrl;

		const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
			user_metadata: userMetadata,
		});
		if (error) {
			throw new ApiError(400, "failed to update auth metadata");
		}
	}

	const updated = await updateProfile(userId, {
		name: body.name,
		avatarUrl: body.avatarUrl,
	});

	return { profile: updated };
}

export async function logout(accessToken: string) {
	const { error } = await supabaseAdmin.auth.admin.signOut(
		accessToken,
		"local",
	);
	if (error) {
		throw new ApiError(400, "failed to sign out");
	}

	return { success: true };
}
