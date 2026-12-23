import { Elysia, t } from "elysia";
import { listProfiles, updateProfileRole } from "../services/profiles";
import { ApiError } from "../utils/api-error";
import { requireAdmin } from "../utils/auth";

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
							return { ...result, viewer: session.user };
						} catch {
							throw new ApiError(500, "failed to list profiles");
						}
					},
					{
						query: t.Object({
							page: t.Optional(
								t.Integer({ minimum: 1, maximum: 1000000, default: 1 }),
							),
							limit: t.Optional(
								t.Integer({ minimum: 1, maximum: 100, default: 25 }),
							),
						}),
						detail: {
							summary: "List profiles by creation date, newest first",
						},
					},
				)
				.patch(
					"/admin/users/:id/role",
					async ({ body, params }) => {
						try {
							const profile = await updateProfileRole(params.id, body.role);
							return { profile };
						} catch {
							throw new ApiError(500, "failed to update role");
						}
					},
					{
						params: t.Object({ id: t.String({ format: "uuid" }) }),
						body: t.Object({
							role: t.String({ minLength: 1 }),
						}),
						detail: {
							summary: "Update a user's role",
						},
					},
				),
	);
