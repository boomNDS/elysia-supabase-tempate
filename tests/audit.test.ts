import { expect, spyOn, test } from "bun:test";
import { auditRequest, identify } from "../src/lib/audit";

test("audit records correlate role changes without logging credentials or request data", () => {
	const log = spyOn(console, "log").mockImplementation(() => {});
	try {
		const request = new Request(
			"https://api.invalid/admin/users/target/role?secret=private",
			{
				method: "PATCH",
				headers: { authorization: "Bearer sensitive" },
				body: "confidential",
			},
		);
		identify(request, "actor", "target", "admin");
		auditRequest(request, "request-1", "/admin/users/:id/role", 200);
		auditRequest(
			new Request("https://api.invalid/auth/login"),
			"request-2",
			"/auth/login",
			401,
		);
		const events = log.mock.calls.map(([line]) => JSON.parse(line));
		expect(events).toEqual([
			{
				time: expect.any(String),
				event: "audit",
				action: "admin.set_role",
				requestId: "request-1",
				actorId: "actor",
				targetId: "target",
				role: "admin",
				status: 200,
				outcome: "success",
			},
			{
				time: expect.any(String),
				event: "audit",
				action: "auth.login",
				requestId: "request-2",
				status: 401,
				outcome: "failure",
			},
		]);
	} finally {
		log.mockRestore();
	}
});
