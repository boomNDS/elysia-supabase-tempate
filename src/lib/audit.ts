const actions = new Map([
	["/auth/login", "auth.login"],
	["/auth/signup", "auth.signup"],
	["/auth/logout", "auth.logout"],
	["/auth/refresh", "auth.refresh"],
	["/auth/profile", "profile.update"],
	["/auth/forgot-password", "password.request"],
	["/auth/reset-password", "password.reset"],
	["/auth/magic-link", "auth.magic_link"],
	["/admin/users", "admin.list_users"],
	["/admin/users/:id/role", "admin.set_role"],
	["/email/send", "admin.send_email"],
]);

type Identity = { actorId?: string; targetId?: string; role?: string };
const identities = new WeakMap<Request, Identity>();
export function identify(
	request: Request,
	actorId: string,
	targetId?: string,
	role?: string,
) {
	identities.set(request, { actorId, targetId, role });
}

// Audit events are independent of diagnostic LOG_LEVEL. Never serialize a request or session.
export function audit(
	action: string,
	status: number,
	identity: Identity,
	requestId?: string,
) {
	const record = {
		time: new Date().toISOString(),
		event: "audit",
		action,
		requestId,
		status,
		outcome: status < 400 ? "success" : "failure",
		actorId: identity.actorId,
		targetId: identity.targetId,
		role: identity.role,
	};
	console.log(JSON.stringify(record));
	return record;
}

export function auditRequest(
	request: Request,
	requestId: string,
	route: string,
	status: number,
) {
	const action = actions.get(route);
	const identity = identities.get(request) ?? {};
	identities.delete(request);
	if (action) return audit(action, status, identity, requestId);
}
