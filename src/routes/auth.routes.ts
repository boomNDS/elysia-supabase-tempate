import { Elysia } from "elysia";
import { identify } from "../lib/audit";
import * as schemas from "../schemas/auth";
import { bearer, contracts, mutationHeaders } from "../schemas/responses";
import * as auth from "../services/auth-service";
import { idempotent } from "../services/idempotency";
import { requireSession } from "../utils/auth";
import { ok } from "../utils/response";
export const authRouter = new Elysia({ name: "authRoutes" })
	.post(
		"/auth/forgot-password",
		async ({ body }) => ok(await auth.forgotPassword(body)),
		{
			response: contracts.sent,
			body: schemas.forgotPasswordSchema,
			detail: {
				summary: "Request a password reset token (email sent if user exists)",
				tags: ["auth"],
			},
		},
	)
	.post(
		"/auth/reset-password",
		async ({ body, request }) => {
			const { userId, ...result } = await auth.resetPassword(body);
			identify(request, userId);
			return ok(result);
		},
		{
			response: contracts.reset,
			body: schemas.resetPasswordSchema,
			detail: {
				description: "Supply the single-use tokenHash from the recovery email.",
				summary: "Reset password with a valid reset token",
				tags: ["auth"],
			},
		},
	)
	.post(
		"/auth/login",
		async ({ body, request }) => {
			const result = await auth.login(body);
			identify(request, result.user.id);
			return ok(result);
		},
		{
			response: contracts.login,
			body: schemas.loginSchema,
			detail: {
				summary:
					"Sign in with email/password and return Supabase session tokens",
				tags: ["auth"],
			},
		},
	)
	.post(
		"/auth/signup",
		async ({ body, request }) => {
			const result = await auth.signup(body);
			identify(request, result.user.id);
			return ok(result);
		},
		{
			response: contracts.signup,
			body: schemas.signupSchema,
			detail: {
				summary: "Sign up with email/password and create a profile",
				tags: ["auth"],
			},
		},
	)
	.post(
		"/auth/magic-link",
		async ({ body }) => ok(await auth.magicLink(body)),
		{
			response: contracts.sent,
			body: schemas.magicLinkSchema,
			detail: {
				summary: "Send a magic link email",
				tags: ["auth"],
			},
		},
	)
	.post(
		"/auth/refresh",
		async ({ body, request }) => {
			const { userId, ...result } = await auth.refresh(body);
			identify(request, userId);
			return ok(result);
		},
		{
			response: contracts.refresh,
			body: schemas.refreshSchema,
			detail: { summary: "Rotate a refresh token", tags: ["auth"] },
		},
	)
	.use(requireSession())
	.patch(
		"/auth/profile",
		async ({ body, session, headers }) =>
			ok(
				await idempotent(
					headers["idempotency-key"],
					session.user.id,
					"profile.update",
					[body.name, body.avatarUrl],
					() => auth.editProfile(body, session.user.id),
				),
			),
		{
			headers: mutationHeaders,
			response: contracts.profile,
			body: schemas.updateProfileSchema,
			detail: {
				security: bearer,
				summary: "Update the current user's profile",
				tags: ["auth"],
			},
		},
	)

	.get("/auth/me", ({ session }) => ok({ session }), {
		response: contracts.me,
		detail: {
			security: bearer,
			summary: "Inspect current Supabase session",
			tags: ["auth"],
		},
	})
	.post(
		"/auth/logout",
		async ({ session }) => ok(await auth.logout(session.accessToken)),
		{
			response: contracts.logout,
			detail: {
				security: bearer,
				summary: "Sign out of Supabase session",
				tags: ["auth"],
			},
		},
	);
