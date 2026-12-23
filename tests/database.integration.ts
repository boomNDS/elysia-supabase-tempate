import assert from "node:assert/strict";

const db = new URL(process.env.TEST_DATABASE_URL ?? "");
assert.equal(db.hostname, "127.0.0.1");
assert.equal(db.pathname, "/template_test");
const adminId = crypto.randomUUID();
const targetId = crypto.randomUUID();
let writes = 0;
const upstream = Bun.serve({
	hostname: "127.0.0.1",
	port: 0,
	fetch(request) {
		const url = new URL(request.url);
		if (url.pathname === "/auth/v1/user") return Response.json({ id: adminId });
		if (url.pathname !== "/rest/v1/profiles")
			return new Response(null, { status: 404 });
		const now = new Date().toISOString();
		const row = {
			id: adminId,
			name: "Test",
			role: "admin",
			banned: false,
			avatar_url: null,
			created_at: now,
			updated_at: now,
		};
		if (request.method === "PATCH") {
			writes++;
			return Response.json({ ...row, id: targetId });
		}
		return Response.json([row]);
	},
});
Object.assign(process.env, {
	DATABASE_URL: db.href,
	NODE_ENV: "test",
	DB_POOL_MAX: "2",
	AUDIT_RETENTION_DAYS: "30",
	MAX_BODY_BYTES: "1024",
	TRUSTED_PROXIES: "127.0.0.1",
	RATE_LIMIT_MAX: "11",
	RATE_LIMIT_WINDOW_MS: "3600000",
	SIGNUP_RATE_LIMIT_MAX: "1",
	LOGIN_RATE_LIMIT_MAX: "1",
	RECOVERY_RATE_LIMIT_MAX: "1",
	MAGIC_LINK_RATE_LIMIT_MAX: "1",
	AUTH_RATE_LIMIT_WINDOW_MS: "3600000",
	SIGNUP_RATE_LIMIT_WINDOW_MS: "3600000",
	SUPABASE_URL: upstream.url.origin,
	ADMIN_ROLE: "admin",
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
		"SELECT relname FROM pg_class WHERE relnamespace='public'::regnamespace AND relname IN ('profiles','rate_limit','audit_event','mutation_receipt') AND relrowsecurity",
	);
	assert.equal(roles.rowCount, 4);
	const claims = await Promise.all(
		Array.from({ length: 20 }, () => claimWindow(key, 3600000, 1)),
	);
	assert.equal(claims.filter(Boolean).length, 1);
	assert.ok(pool.totalCount <= 2);
	const { pruneAudit } = await import("../src/services/audit-store");
	await pool.query(
		"INSERT INTO audit_event(created_at,event) VALUES (now()-interval '31 days',$1),(now()-interval '29 days',$1)",
		[JSON.stringify({ key })],
	);
	await pruneAudit();
	assert.equal(
		(await pool.query("SELECT FROM audit_event WHERE event->>'key'=$1", [key]))
			.rowCount,
		1,
	);
	await pool.query("DELETE FROM audit_event WHERE event->>'key'=$1", [key]);
	const { idempotent } = await import("../src/services/idempotency");
	const actor = crypto.randomUUID();
	const receiptKeys: string[] = [];
	let executions = 0;
	const perform = async (providerKey?: string) => {
		assert.ok(providerKey);
		receiptKeys.push(providerKey);
		executions++;
		await Bun.sleep(40);
		return { sent: true };
	};
	const send = (user = actor, to = "test@example.com") =>
		idempotent(key, user, "admin.send_email", [to], perform);
	try {
		const attempts = await Promise.allSettled(
			Array.from({ length: 8 }, () => send()),
		);
		assert.ok(attempts.some((r) => r.status === "fulfilled"));
		for (const r of attempts)
			if (r.status === "rejected") assert.equal(r.reason.status, 409);
		assert.deepEqual(await send(), { sent: true });
		assert.equal(executions, 1);
		await assert.rejects(send(actor, "other@example.com"), { status: 409 });
		await send(crypto.randomUUID());
		assert.equal(executions, 2);
		await pool.query(
			"UPDATE mutation_receipt SET expires_at=now()-interval '1 minute' WHERE scope=$1",
			[receiptKeys[0]],
		);
		await send();
		assert.equal(executions, 3);
	} finally {
		await pool.query("DELETE FROM mutation_receipt WHERE scope=ANY($1)", [
			receiptKeys,
		]);
	}
	const urls = apps.map((app) => {
		app.listen({ hostname: "127.0.0.1", port: 0 });
		return `http://127.0.0.1:${app.server?.port}`;
	});
	const oversized = await fetch(`${urls[0]}/auth/login`, {
		method: "POST",
		body: "x".repeat(2048),
	});
	assert.equal(oversized.status, 413);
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
	const proxyIP = "192.0.2.47";
	const forwarded = await fetch(`${urls[0]}/auth/me`, {
		headers: { "X-Forwarded-For": proxyIP },
	});
	assert.equal(forwarded.status, 401);
	await pool.query("DELETE FROM rate_limit WHERE key LIKE $1", [
		`api:${proxyIP}:%`,
	]);
	const roleKey = crypto.randomUUID();
	const changeRole = async (role: string, token = true) =>
		fetch(`${urls[0]}/admin/users/${targetId}/role`, {
			method: "PATCH",
			headers: {
				"content-type": "application/json",
				"X-Forwarded-For": proxyIP,
				"Idempotency-Key": roleKey,
				...(token ? { authorization: "Bearer test" } : {}),
			},
			body: JSON.stringify({ role }),
		});
	const initial = await changeRole("admin");
	assert.equal(initial.status, 200);
	const replay = await changeRole("admin");
	assert.equal(replay.status, 200);
	assert.deepEqual(await replay.json(), await initial.json());
	assert.equal((await changeRole("user")).status, 409);
	assert.equal((await changeRole("admin", false)).status, 401);
	assert.equal(writes, 1);
	await pool.query("DELETE FROM rate_limit WHERE key LIKE $1", [
		`api:${proxyIP}:%`,
	]);
	await pool.query(
		"DELETE FROM mutation_receipt WHERE result->'data'->'profile'->>'id'=$1",
		[targetId],
	);
	const stored = await pool.query(
		"SELECT FROM audit_event WHERE event->>'action' = 'auth.login' AND event->>'status'='400'",
	);
	assert.ok(stored.rowCount);
	console.log(
		"Readiness, RLS, concurrent claims and shared HTTP limits passed",
	);
} finally {
	for (const app of apps) if (app.server) await app.stop();
	await clean();
	await upstream.stop(true);
	await pool.end();
}
process.exit(0);
