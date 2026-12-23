import { Elysia } from "elysia";
import * as schemas from "../schemas/auth";
import * as auth from "../services/auth-service";
import { getAccessToken, requireSession } from "../utils/auth";
export const authRouter = new Elysia({ name: "authRoutes" })
	.post("/auth/forgot-password", ({ body }) => auth.forgotPassword(body), {
		body: schemas.forgotPasswordSchema,
		detail: {
			summary: "Request a password reset token (email sent if user exists)",
			tags: ["auth"],
		},
	})
	.post(
		"/auth/reset-password",
		({ body, request }) => auth.resetPassword(body, getAccessToken(request)),
		{
			body: schemas.resetPasswordSchema,
			detail: {
				summary: "Reset password with a valid reset token",
				tags: ["auth"],
			},
		},
	)
	.post("/auth/login", ({ body }) => auth.login(body), {
		body: schemas.loginSchema,
		detail: {
			summary: "Sign in with email/password and return Supabase session tokens",
			tags: ["auth"],
		},
	})
	.post("/auth/signup", ({ body }) => auth.signup(body), {
		body: schemas.signupSchema,
		detail: {
			summary: "Sign up with email/password and create a profile",
			tags: ["auth"],
		},
	})
	.post("/auth/magic-link", ({ body }) => auth.magicLink(body), {
		body: schemas.magicLinkSchema,
		detail: {
			summary: "Send a magic link email",
			tags: ["auth"],
		},
	})
	.post("/auth/refresh", ({ body }) => auth.refresh(body), {
		body: schemas.refreshSchema,
	})
	.use(requireSession())
	.patch(
		"/auth/profile",
		({ body, session }) => auth.editProfile(body, session.user.id),
		{
			body: schemas.updateProfileSchema,
			detail: {
				summary: "Update the current user's profile",
				tags: ["auth"],
			},
		},
	)

	.get("/auth/me", ({ session }) => ({ session }), {
		detail: {
			summary: "Inspect current Supabase session",
			tags: ["auth"],
		},
	})
	.post("/auth/logout", ({ session }) => auth.logout(session.accessToken), {
		detail: {
			summary: "Sign out of Supabase session",
			tags: ["auth"],
		},
	});
