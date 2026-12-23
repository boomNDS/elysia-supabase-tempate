import { Elysia } from "elysia";
import { pool } from "../lib/prisma";
import { ApiError } from "../utils/api-error";

export const systemRouter = new Elysia({ name: "systemRoutes" })
	.get(
		"/health",
		() => {
			try {
				return {
					uptimeMs: Math.round(process.uptime() * 1000),
				};
			} catch {
				throw new ApiError(500, "health check failed");
			}
		},
		{
			detail: {
				summary: "Health check",
				tags: ["system"],
			},
		},
	)
	.get(
		"/ready",
		async () => {
			try {
				const probe = { text: "SELECT 1", query_timeout: 2000 };
				await pool.query(probe);
				return { ready: true };
			} catch {
				throw new ApiError(503, "database unavailable");
			}
		},
		{ detail: { summary: "Database readiness", tags: ["system"] } },
	);
