import { expect, test } from "bun:test";

Object.assign(process.env, {
	NODE_ENV: "test",
	MAX_BODY_BYTES: "65536",
	RESEND_API_KEY: "",
	RATE_LIMIT_MAX: "100",
	CORS_ORIGINS: "https://example.invalid",
	DATABASE_URL: "postgresql://test:test@127.0.0.1:1/test",
	SUPABASE_URL: "https://example.invalid",
	SUPABASE_PUBLISHABLE_KEY: "test-public",
	SUPABASE_SECRET_KEY: "test-secret",
});

const { createApp } = await import("../src/app");
const app = createApp();

test("health returns the shared success envelope", async () => {
	const res = await app.handle(new Request("http://localhost/health"));
	expect(res.status).toBe(200);
	expect(await res.json()).toEqual({
		status: 200,
		message: "ok",
		data: { uptimeMs: expect.any(Number) },
	});
});

for (const authorization of ["", "Basic invalid"]) {
	test(`/auth/me rejects ${authorization || "missing credentials"}`, async () => {
		const res = await app.handle(
			new Request("http://localhost/auth/me", {
				headers: authorization ? { authorization } : {},
			}),
		);
		expect(res.status).toBe(401);
		expect(await res.json()).toEqual({ status: 401, message: "unauthorized" });
	});
}

test("admin endpoints require a session", async () => {
	const res = await app.handle(new Request("http://localhost/admin/users"));
	expect(res.status).toBe(401);
});

test("OpenAPI schema remains unwrapped", async () => {
	const res = await app.handle(new Request("http://localhost/docs/json"));
	expect(res.status).toBe(200);
	const spec = await res.json();
	expect(spec).toMatchObject({
		components: { securitySchemes: { bearerAuth: { scheme: "bearer" } } },
		paths: {
			"/auth/login": {
				post: {
					responses: {
						200: {
							content: {
								"application/json": {
									schema: { required: ["status", "message", "data"] },
								},
							},
						},
					},
				},
			},
			"/admin/users": {
				get: {
					security: [{ bearerAuth: [] }],
					parameters: [
						{ name: "page", schema: { default: 1 } },
						{ name: "limit", schema: { maximum: 100, default: 25 } },
					],
				},
			},
			"/email/send": { post: { security: [{ bearerAuth: [] }] } },
			"/ready": {
				get: { responses: { 503: { description: expect.any(String) } } },
			},
		},
	});
});

test("production docs require authorization", async () => {
	const { appConfig } = await import("../src/config");
	const previous = appConfig.nodeEnv;
	try {
		appConfig.nodeEnv = "production";
		const production = createApp();
		for (const path of ["/docs", "/docs/json"]) {
			const res = await production.handle(
				new Request(`http://localhost${path}`),
			);
			expect(res.status).toBe(401);
		}
	} finally {
		appConfig.nodeEnv = previous;
	}
});

test("invalid login payload returns a validation error", async () => {
	const res = await app.handle(
		new Request("http://localhost/auth/login", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ to: "invalid" }),
		}),
	);
	expect(res.status).toBe(400);
	expect(await res.json()).toMatchObject({
		status: 400,
		message: "validation failed",
	});
});

for (const [path, method, body] of [
	["/email/send", "POST", { to: "recipient@example.com" }],
	["/auth/profile", "PATCH", { name: "Example" }],
] as const) {
	test(`${path} requires authentication`, async () => {
		const res = await app.handle(
			new Request(`http://localhost${path}`, {
				method,
				headers: { "content-type": "application/json" },
				body: JSON.stringify(body),
			}),
		);
		expect(res.status).toBe(401);
	});
}

test("request IDs are distinct on success and errors", async () => {
	const ids = new Set<string>();
	for (const path of ["/health", "/auth/me", "/missing"]) {
		const response = await app.handle(new Request(`http://localhost${path}`));
		const id = response.headers.get("x-request-id");
		expect(id).toBeTruthy();
		if (id) ids.add(id);
	}
	expect(ids.size).toBe(3);
});
test("readiness fails safely when PostgreSQL is unavailable", async () => {
	const res = await app.handle(new Request("http://localhost/ready"));
	expect(res.status).toBe(503);
	expect(await res.json()).toEqual({
		status: 503,
		message: "database unavailable",
	});
});

test("unexpected errors never expose their original message", async () => {
	const failing = createApp().get("/failure", () => {
		throw new Error("private diagnostic");
	});
	const res = await failing.handle(new Request("http://localhost/failure"));
	expect(res.status).toBe(500);
	expect(await res.json()).toEqual({
		status: 500,
		message: "internal server error",
	});
});

test("invalid response payloads are server errors", async () => {
	const { contracts } = await import("../src/schemas/responses");
	const { ok } = await import("../src/utils/response");
	const invalid = createApp().get("/invalid", () => ok({ uptimeMs: -1 }), {
		response: contracts.health,
	});
	const res = await invalid.handle(new Request("http://localhost/invalid"));
	expect(res.status).toBe(500);
	expect(await res.json()).toEqual({
		status: 500,
		message: "internal server error",
	});
});

test("request limits count bytes without relying on a length header", async () => {
	const response = await app.handle(
		new Request("http://localhost/auth/login", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ name: "é".repeat(33000) }),
		}),
	);
	expect(response.status).toBe(413);
	expect(await response.json()).toEqual({
		status: 413,
		message: "request body too large",
	});
});
