import { Elysia } from "elysia";
import { appConfig } from "../config";
import { identify } from "../lib/audit";
import { supabaseAdmin } from "../lib/supabase";
import { ensureProfile } from "../services/auth-service";
import { getProfileById } from "../services/profiles";
import { ApiError } from "./api-error";

export const getAccessToken = (request: Request) =>
	request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];

export async function authenticate(request: Request, adminOnly = false) {
	const accessToken = getAccessToken(request);
	if (!accessToken) throw new ApiError(401, "unauthorized");
	const {
		data: { user },
		error,
	} = await supabaseAdmin.auth.getUser(accessToken);
	if (error || !user) throw new ApiError(401, "unauthorized");
	identify(request, user.id);
	const profile =
		(await getProfileById(user.id)) ??
		(await ensureProfile(
			user.id,
			user.user_metadata?.name ?? user.email ?? "User",
		));
	if (profile.banned || (adminOnly && profile.role !== appConfig.adminRole))
		throw new ApiError(403, "forbidden");
	return { user, profile, accessToken };
}

export const requireSession = (adminOnly = false) =>
	new Elysia().derive({ as: "scoped" }, async ({ request }) => ({
		session: await authenticate(request, adminOnly),
	}));
export const requireAdmin = () => requireSession(true);
