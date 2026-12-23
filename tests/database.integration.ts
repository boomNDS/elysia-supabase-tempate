import assert from "node:assert/strict";

const db = new URL(process.env.TEST_DATABASE_URL ?? "");
assert.equal(db.hostname, "127.0.0.1");
assert.equal(db.pathname, "/template_test");
Object.assign(process.env, {
	DATABASE_URL: db.href,
	NODE_ENV: "test",
	RATE_LIMIT_MAX: "11",
	RATE_LIMIT_WINDOW_MS: "3600000",
	SIGNUP_RATE_LIMIT_MAX: "1",
	LOGIN_RATE_LIMIT_MAX: "1",
	RECOVERY_RATE_LIMIT_MAX: "1",
	MAGIC_LINK_RATE_LIMIT_MAX: "1",
	AUTH_RATE_LIMIT_WINDOW_MS: "3600000",
	SIGNUP_RATE_LIMIT_WINDOW_MS: "3600000",
	SUPABASE_URL: "https://example.invalid",
	SUPABASE_PUBLISHABLE_KEY: "test",
	SUPABASE_SECRET_KEY: "test",
	RESEND_API_KEY: "",
});
const { createApp } = await import("../src/app");
const { pool } = await import("../src/lib/prisma");
const { claimWindow } = await import("../src/services/limits");
const apps = [createApp(), createApp()];
const key = `test:${crypto.randomUUID()}`;
const clean = () =>
	pool.query(
		"DELETE FROM rate_limit WHERE key LIKE $1 OR key LIKE 'api:127.0.0.1:%' OR key ~ '^(signup|login|forgot-password|reset-password|magic-link):127[.]0[.]0[.]1:'",
		[`${key}:%`],
	);
try {
	await clean();
	const roles = await pool.query(
		"SELECT relname FROM pg_class WHERE relnamespace='public'::regnamespace AND relname IN ('profiles','rate_limit') AND relrowsecurity",
	);
	assert.equal(roles.rowCount, 2);
	const claims = await Promise.all(
		Array.from({ length: 20 }, () => claimWindow(key, 3600000, 1)),
	);
	assert.equal(claims.filter(Boolean).length, 1);
	const urls = apps.map((app) => {
		app.listen({ hostname: "127.0.0.1", port: 0 });
		return `http://127.0.0.1:${app.server?.port}`;
	});
	const ready = await fetch(`${urls[0]}/ready`);
	assert.equal(ready.status, 200);
	assert.deepEqual(await ready.json(), {
		status: 200,
		message: "ok",
		data: { ready: true },
	});
	for (const endpoint of [
		"signup",
		"login",
		"forgot-password",
		"reset-password",
		"magic-link",
	])
		for (const [i, expected] of [400, 429].entries()) {
			const res = await fetch(`${urls[i]}/auth/${endpoint}${i ? "/" : ""}`, {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: "{}",
			});
			assert.equal(res.status, expected);
			if (expected === 429)
				assert.ok(Number(res.headers.get("retry-after")) > 0);
		}
	for (const [i, expected] of [401, 429].entries()) {
		const res = await fetch(`${urls[i]}/auth/me`);
		assert.equal(res.status, expected);
		if (expected === 429) assert.ok(Number(res.headers.get("retry-after")) > 0);
	}
	assert.equal((await fetch(`${urls[0]}/health`)).status, 200);
	console.log(
		"Readiness, RLS, concurrent claims and shared HTTP limits passed",
	);
} finally {
	for (const app of apps) if (app.server) await app.stop();
	await clean();
	await pool.end();
}
process.exit(0);
