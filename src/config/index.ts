import { env } from "./env";

export const appConfig = {
	port: env.PORT,
	maxBodyBytes: env.MAX_BODY_BYTES,
	poolMax: env.DB_POOL_MAX,
	poolIdleMs: env.DB_POOL_IDLE_MS,
	connectTimeoutMs: env.DB_CONNECT_TIMEOUT_MS,
	externalTimeoutMs: env.EXTERNAL_TIMEOUT_MS,
	auditRetentionDays: env.AUDIT_RETENTION_DAYS,
	trustedProxies: env.TRUSTED_PROXIES,
	workers: env.WORKERS,
	corsOrigins: env.CORS_ORIGINS,
	rateLimitWindowMs: env.RATE_LIMIT_WINDOW_MS,
	rateLimitMax: env.RATE_LIMIT_MAX,
	resendApiKey: env.RESEND_API_KEY,
	emailFrom: env.EMAIL_FROM ?? "no-reply@example.com",
	nodeEnv: env.NODE_ENV,
	databaseUrl: env.DATABASE_URL,
	adminRole: env.ADMIN_ROLE,
	signupMinPasswordLength: env.SIGNUP_MIN_PASSWORD_LENGTH,
	signupPwnedChecks: env.SIGNUP_PWNED_CHECKS,
	signupRateLimitWindowMs: env.SIGNUP_RATE_LIMIT_WINDOW_MS,
	signupRateLimitMax: env.SIGNUP_RATE_LIMIT_MAX,
	authRateLimitWindowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
	loginRateLimitMax: env.LOGIN_RATE_LIMIT_MAX,
	recoveryRateLimitMax: env.RECOVERY_RATE_LIMIT_MAX,
	magicLinkRateLimitMax: env.MAGIC_LINK_RATE_LIMIT_MAX,
	frontendUrl: env.FRONTEND_URL,
	supabaseUrl: env.SUPABASE_URL,
	supabasePublishableKey: env.SUPABASE_PUBLISHABLE_KEY,
	supabaseSecretKey: env.SUPABASE_SECRET_KEY,
	magicLinkRedirectUrl:
		env.SUPABASE_MAGIC_LINK_REDIRECT_URL ??
		(env.FRONTEND_URL
			? new URL("/auth", env.FRONTEND_URL).toString()
			: undefined),
	passwordResetRedirectUrl:
		env.SUPABASE_PASSWORD_RESET_REDIRECT_URL ??
		(env.FRONTEND_URL
			? new URL("/auth/forget", env.FRONTEND_URL).toString()
			: undefined),
};
