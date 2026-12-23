import { Elysia } from "elysia";
import { pool } from "../lib/prisma";
import { withStatus } from "../utils/response";

export const systemRouter = new Elysia({ name: "systemRoutes" })
	.get(
		"/health",
		({ set }) => {
			try {
				return {
					uptimeMs: Math.round(process.uptime() * 1000),
				};
			} catch {
				return withStatus(set, 500, "health check failed");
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
		async ({ set }) => {
			try {
				const probe = { text: "SELECT 1", query_timeout: 2000 };
				await pool.query(probe);
				return { ready: true };
			} catch {
				return withStatus(set, 503, "database unavailable");
			}
		},
		{ detail: { summary: "Database readiness", tags: ["system"] } },
	);
