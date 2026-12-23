// Run as a separate process against a disposable local Supabase project.
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const url = process.env.API_URL;
const anon = process.env.ANON_KEY;
const secret = process.env.SERVICE_ROLE_KEY;
if (!url || !/^http:\/\/127\.0\.0\.1:\d+$/.test(url) || !anon || !secret)
	throw new Error("Use local Supabase status -o env");
Object.assign(process.env, {
	NODE_ENV: "test",
	SUPABASE_URL: url,
	SUPABASE_PUBLISHABLE_KEY: anon,
	SUPABASE_SECRET_KEY: secret,
	DATABASE_URL: "postgresql://localhost/unused",
	ADMIN_ROLE: "admin",
	SIGNUP_PWNED_CHECKS: "false",
	RESEND_API_KEY: "",
});
const { createApp } = await import("../src/app");
const app = createApp();
const admin = createClient(url, secret, {
	auth: { persistSession: false, autoRefreshToken: false },
});
const email = `integration-${crypto.randomUUID()}@example.com`;
const password = `Aa9!${crypto.randomUUID()}`;
async function call(
	path: string,
	body?: object,
	token?: string,
	status = 200,
	method = body ? "POST" : "GET",
) {
	const response = await app.handle(
		new Request(`http://localhost${path}`, {
			method,
			headers: {
				"content-type": "application/json",
				...(token ? { authorization: `Bearer ${token}` } : {}),
			},
			body: JSON.stringify(body),
		}),
	);
	assert.equal(response.status, status, path);
	const result = (await response.json()) as {
		status: number;
		data: {
			accessToken: string;
			refreshToken: string;
			profile: { id: string; role: string; name: string };
			profiles: { id: string }[];
			pagination: { page: number; limit: number; hasNext: boolean };
		};
	};
	assert.equal(result.status, status);
	return result.data;
}
const signup = await call("/auth/signup", { email, password, name: "Example" });
const id = signup.profile.id;
try {
	assert.equal(signup.profile.role, "user");
	const login = await call("/auth/login", { email, password });
	assert.equal(login.profile.id, id);
	const session = await call("/auth/refresh", {
		refreshToken: login.refreshToken,
	});
	const token = session.accessToken;
	assert.ok(token);
	await call("/auth/me", undefined, token);
	const edited = await call(
		"/auth/profile",
		{ name: "Updated" },
		token,
		200,
		"PATCH",
	);
	assert.equal(edited.profile.name, "Updated");
	await call("/admin/users", undefined, token, 403);
	await call("/email/send", { to: email }, token, 403);
	const browser = createClient(url, anon, {
		global: { headers: { Authorization: `Bearer ${token}` } },
	});
	for (const table of ["profiles", "rate_limit"]) {
		const { data, error } = await browser.from(table).select("*");
		assert.ok(error?.code === "42501" || data?.length === 0);
	}
	const update = async (values: object) => {
		const { error } = await admin
			.from("profiles")
			.update(values)
			.eq("id", id)
			.select("id")
			.single();
		assert.equal(error, null);
	};
	await update({ role: "admin" });
	const first = await call("/admin/users", undefined, token);
	assert.equal(first.pagination.page, 1);
	assert.equal(first.pagination.limit, 25);
	for (const query of ["limit=101", "page=0", "page=1.2", "limit=-1"])
		await call(`/admin/users?${query}`, undefined, token, 400);
	const other = crypto.randomUUID();
	try {
		const { error } = await admin.from("profiles").insert({
			id: other,
			name: "Second",
			updated_at: new Date().toISOString(),
		});
		assert.equal(error, null);
		const promoted = await call(
			`/admin/users/${other}/role`,
			{ role: "admin" },
			token,
			200,
			"PATCH",
		);
		assert.equal(promoted.profile.role, "admin");
		const page1 = await call("/admin/users?limit=1", undefined, token);
		const page2 = await call("/admin/users?limit=1&page=2", undefined, token);
		assert.deepEqual(page1.pagination, { page: 1, limit: 1, hasNext: true });
		assert.equal(page1.profiles.length, 1);
		assert.ok(page1.profiles[0]);
		assert.ok(page2.profiles[0]);
		assert.notEqual(page1.profiles[0].id, page2.profiles[0].id);
	} finally {
		const { error } = await admin.from("profiles").delete().eq("id", other);
		assert.equal(error, null);
	}

	await update({ banned: true });
	await call("/auth/me", undefined, token, 403);
	await update({ banned: false, role: "user" });
	await call("/auth/logout", {}, token);
	await call(
		"/auth/refresh",
		{ refreshToken: session.refreshToken },
		undefined,
		401,
	);
	const recovery = await admin.auth.admin.generateLink({
		type: "recovery",
		email,
	});
	assert.equal(recovery.error, null);
	const changed = `${password}New`;
	const reset = {
		tokenHash: recovery.data.properties.hashed_token,
		password: changed,
	};
	await call(
		"/auth/reset-password",
		{ accessToken: token, password: changed },
		token,
		400,
	);
	await call("/auth/reset-password", reset);
	await call("/auth/reset-password", reset, undefined, 401);
	await call("/auth/login", { email, password }, undefined, 401);
	await call("/auth/login", { email, password: changed });
	console.log("Auth, profiles, RLS and role enforcement passed");
} finally {
	const deleted = await admin.auth.admin.deleteUser(id);
	const profile = await admin.from("profiles").delete().eq("id", id);
	assert.equal(deleted.error, null);
	assert.equal(profile.error, null);
}
process.exit(0); // The application retains background cron timers.
