import { expect, test } from "bun:test";

test("seed requires an explicit verified user and updates only an active matching profile", async () => {
	const id = crypto.randomUUID();
	let verified = false;
	const writes: unknown[] = [];
	const server = Bun.serve({
		hostname: "127.0.0.1",
		port: 0,
		async fetch(request) {
			const url = new URL(request.url);
			if (url.pathname === `/auth/v1/admin/users/${id}`)
				return Response.json({
					id,
					email_confirmed_at: verified ? new Date().toISOString() : null,
				});
			if (request.method === "PATCH" && url.pathname === "/rest/v1/profiles") {
				writes.push({
					id: url.searchParams.get("id"),
					banned: url.searchParams.get("banned"),
					body: await request.json(),
				});
				return Response.json({ id });
			}
			return new Response(null, { status: 404 });
		},
	});
	const run = async (userId: string) =>
		Bun.spawn(["bun", "prisma/seed.ts"], {
			env: {
				...process.env,
				NODE_ENV: "test",
				SUPABASE_URL: server.url.origin,
				SUPABASE_SECRET_KEY: "test",
				SUPABASE_PUBLISHABLE_KEY: "anon",
				DATABASE_URL: "postgresql://127.0.0.1:1/unused",
				SEED_ADMIN_USER_ID: userId,
				ADMIN_ROLE: "operator",
			},
			stderr: "pipe",
			stdout: "pipe",
		}).exited;
	try {
		expect(await run("")).toBe(1);
		expect(await run(id)).toBe(1);
		expect(writes).toHaveLength(0);
		verified = true;
		expect(await run(id)).toBe(0);
		expect(writes).toEqual([
			{
				id: `eq.${id}`,
				banned: "eq.false",
				body: { role: "operator", updated_at: expect.any(String) },
			},
		]);
	} finally {
		await server.stop(true);
	}
});
