import { Elysia } from "elysia";
import { pool } from "../lib/prisma";
import { contracts } from "../schemas/responses";
import { ApiError } from "../utils/api-error";
import { ok } from "../utils/response";

export const systemRouter = new Elysia({ name: "systemRoutes" })
	.get(
		"/health",
		() => {
			try {
				return ok({ uptimeMs: Math.round(process.uptime() * 1000) });
			} catch {
				throw new ApiError(500, "health check failed");
			}
		},
		{
			response: contracts.health,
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
				return ok({ ready: true });
			} catch {
				throw new ApiError(503, "database unavailable");
			}
		},
		{
			response: contracts.ready,
			detail: { summary: "Database readiness", tags: ["system"] },
		},
	);
