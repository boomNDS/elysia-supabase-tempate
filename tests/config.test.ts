import { expect, test } from "bun:test";
import { envSchema } from "../src/config/schema";

const base = {
	SUPABASE_URL: "https://example.invalid",
	SUPABASE_PUBLISHABLE_KEY: "anon",
	SUPABASE_SECRET_KEY: "server",
	DATABASE_URL: "postgresql://localhost/test",
};
test("configuration defaults are parsed once", () => {
	expect(envSchema.parse(base)).toMatchObject({
		PORT: 3000,
		WORKERS: 0,
		CORS_ORIGINS: ["*"],
		RATE_LIMIT_MAX: 100,
	});
});
for (const [name, value] of Object.entries({
	PORT: "65536",
	WORKERS: "1.5",
	RATE_LIMIT_MAX: "",
	LOGIN_RATE_LIMIT_MAX: "-1",
	SIGNUP_RATE_LIMIT_WINDOW_MS: "0",
	LOG_LEVEL: "verbose",
	ADMIN_ROLE: "user",
	CORS_ORIGINS: "https://app.test/path",
	SUPABASE_URL: "ftp://invalid",
	DATABASE_URL: "https://invalid",
	FRONTEND_URL: "invalid",
	SUPABASE_SECRET_KEY: " ",
})) {
	test(`reject invalid ${name}`, () =>
		expect(envSchema.safeParse({ ...base, [name]: value }).success).toBe(
			false,
		));
}
test("production requires explicit browser origins", () => {
	expect(envSchema.safeParse({ ...base, NODE_ENV: "production" }).success).toBe(
		false,
	);
	expect(
		envSchema.parse({
			...base,
			NODE_ENV: "production",
			CORS_ORIGINS: "https://one.test, https://two.test",
		}).CORS_ORIGINS,
	).toHaveLength(2);
});
