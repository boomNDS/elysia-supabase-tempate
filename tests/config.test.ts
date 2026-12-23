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

test(".env.example documents every app and seed setting exactly once", async () => {
	const template = await Bun.file(
		new URL("../.env.example", import.meta.url),
	).text();
	const names = Array.from(
		template.matchAll(/^(?:# *)?([A-Z][A-Z0-9_]*)=/gm),
		(match) => match[1],
	);
	expect(names.sort()).toEqual(
		[...Object.keys(envSchema.shape), "SEED_ADMIN_USER_ID"].sort(),
	);
});
for (const [name, value] of Object.entries({
	DB_POOL_MAX: "0",
	DB_CONNECT_TIMEOUT_MS: "-1",
	DB_POOL_IDLE_MS: "0",
	AUDIT_RETENTION_DAYS: "0",
	EXTERNAL_TIMEOUT_MS: "0",
	MAX_BODY_BYTES: "0",
	TRUSTED_PROXIES: "0.0.0.0/0",
})) {
	test(`reject unsafe ${name}`, () =>
		expect(envSchema.safeParse({ ...base, [name]: value }).success).toBe(
			false,
		));
}
