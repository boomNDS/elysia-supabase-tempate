import { Elysia, t } from "elysia";
import { identify } from "../lib/audit";
import { bearer, contracts } from "../schemas/responses";
import { listProfiles, updateProfileRole } from "../services/profiles";
import { ApiError } from "../utils/api-error";
import { requireAdmin } from "../utils/auth";
import { ok } from "../utils/response";

export const adminRouter = new Elysia({ name: "adminRoutes" })
	.use(requireAdmin())
	.guard(
		{
			detail: {
				tags: ["admin"],
			},
		},
		(app) =>
			app
				.get(
					"/admin/users",
					async ({ session, query }) => {
						try {
							const result = await listProfiles(
								query.page ?? 1,
								query.limit ?? 25,
							);
							return ok({ ...result, viewer: session.user });
						} catch {
							throw new ApiError(500, "failed to list profiles");
						}
					},
					{
						response: contracts.list,
						query: t.Object({
							page: t.Optional(
								t.Integer({ minimum: 1, maximum: 1000000, default: 1 }),
							),
							limit: t.Optional(
								t.Integer({ minimum: 1, maximum: 100, default: 25 }),
							),
						}),
						detail: {
							security: bearer,
							summary: "List profiles by creation date, newest first",
						},
					},
				)
				.patch(
					"/admin/users/:id/role",
					async ({ body, params, request, session }) => {
						identify(request, session.user.id, params.id, body.role);
						try {
							const profile = await updateProfileRole(params.id, body.role);
							return ok({ profile });
						} catch {
							throw new ApiError(500, "failed to update role");
						}
					},
					{
						response: contracts.profile,
						params: t.Object({ id: t.String({ format: "uuid" }) }),
						body: t.Object({
							role: t.String({
								minLength: 1,
								maxLength: 64,
								pattern: "^[A-Za-z0-9_-]+$",
							}),
						}),
						detail: {
							security: bearer,
							summary: "Update a user's role",
						},
					},
				),
	);
