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
					async ({ session }) => {
						try {
							const profiles = await listProfiles();
							return { profiles, viewer: session.user };
						} catch {
							throw new ApiError(500, "failed to list profiles");
						}
					},
					{
						detail: {
							summary: "List profiles from Supabase for visibility",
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
						body: t.Object({
							role: t.String({ minLength: 1 }),
						}),
						detail: {
							summary: "Update a user's role",
						},
					},
				),
	);
