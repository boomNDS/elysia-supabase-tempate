import { z } from "zod";

const integer = (fallback: number, min = 1, max = 2147483647) =>
	z
		.string()
		.regex(/^\d+$/)
		.transform(Number)
		.pipe(z.int().min(min).max(max))
		.default(fallback);
const http = z.url({ protocol: /^https?$/ }).refine((value) => {
	const url = URL.parse(value);
	if (!url) return false;
	return Boolean(url.hostname) && !url.username && !url.password;
});
const origin = http.refine((value) => URL.parse(value)?.origin === value);
const key = z.string().trim().min(1);
const windowMs = integer(60_000, 1, 86_400_000);

export const envSchema = z
	.object({
		NODE_ENV: z
			.enum(["development", "test", "production"])
			.default("development"),
		MAX_BODY_BYTES: integer(65536, 1, 16777216),
		DB_POOL_MAX: integer(5, 1, 100),
		DB_POOL_IDLE_MS: integer(30000, 100, 600000),
		DB_CONNECT_TIMEOUT_MS: integer(2000, 100, 60000),
		EXTERNAL_TIMEOUT_MS: integer(10000, 100, 120000),
		AUDIT_RETENTION_DAYS: integer(30, 1, 3650),
		TRUSTED_PROXIES: z
			.string()
			.default("")
			.transform((value) =>
				value.trim() ? value.split(",").map((v) => v.trim()) : [],
			)
			.pipe(
				z.array(
					z
						.union([z.ipv4(), z.ipv6(), z.cidrv4(), z.cidrv6()])
						.refine((v) => !v.endsWith("/0")),
				),
			),
		PORT: integer(3000, 1, 65535),
		WORKERS: integer(0, 0, 256),
		CORS_ORIGINS: z
			.string()
			.default("*")
			.transform((value) => value.split(",").map((origin) => origin.trim()))
			.pipe(z.array(z.union([origin, z.literal("*")])).min(1)),
		RATE_LIMIT_WINDOW_MS: windowMs,
		RATE_LIMIT_MAX: integer(100),
		SIGNUP_RATE_LIMIT_WINDOW_MS: windowMs,
		SIGNUP_RATE_LIMIT_MAX: integer(5),
		AUTH_RATE_LIMIT_WINDOW_MS: windowMs,
		LOGIN_RATE_LIMIT_MAX: integer(10),
		RECOVERY_RATE_LIMIT_MAX: integer(5),
		MAGIC_LINK_RATE_LIMIT_MAX: integer(5),
		LOG_LEVEL: z.enum(["debug", "info", "warn", "error", "silent"]).optional(),
		RESEND_API_KEY: z.string().optional(),
		EMAIL_FROM: z
			.string()
			.trim()
			.min(1)
			.regex(/^[^\r\n]+$/)
			.optional(),
		ADMIN_ROLE: key
			.refine(
				(role) => role !== "user",
				"Admin role must differ from the default user role",
			)
			.default("admin"),
		SIGNUP_MIN_PASSWORD_LENGTH: integer(8, 8, 128),
		SIGNUP_PWNED_CHECKS: z
			.enum(["true", "false"])
			.optional()
			.transform((value) => value === "true"),
		FRONTEND_URL: http.optional(),
		SUPABASE_URL: http,
		SUPABASE_PUBLISHABLE_KEY: key,
		SUPABASE_SECRET_KEY: key,
		SUPABASE_MAGIC_LINK_REDIRECT_URL: http.optional(),
		SUPABASE_PASSWORD_RESET_REDIRECT_URL: http.optional(),
		DATABASE_URL: z
			.url({ protocol: /^postgres(ql)?$/ })
			.refine((value) => Boolean(URL.parse(value)?.hostname)),
	})
	.refine(
		(env) =>
			!env.CORS_ORIGINS.includes("*") ||
			(env.NODE_ENV !== "production" && env.CORS_ORIGINS.length === 1),
		{
			path: ["CORS_ORIGINS"],
			message:
				"Use explicit origins in production and never mix wildcards with origins",
		},
	);
