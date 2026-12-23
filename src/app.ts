import { cors } from "@elysiajs/cors";
import { cron } from "@elysiajs/cron";
import { openapi } from "@elysiajs/openapi";
import { Elysia } from "elysia";
import { appConfig } from "./config";
import { appLogger } from "./lib/logger";
import { adminRouter } from "./routes/admin.routes";
import { authRouter } from "./routes/auth.routes";
import { emailRouter } from "./routes/email.routes";
import { systemRouter } from "./routes/system.routes";
import { runCleanup } from "./services/cleanup";
import { pingSupabase } from "./services/keepalive";
import { claimWindow } from "./services/limits";
import { ApiError } from "./utils/api-error";
import { docsGuard } from "./utils/docs-guard";
import { jsonError, responseTransformer, withStatus } from "./utils/response";
import { securityHeaders } from "./utils/security";

const { corsOrigins, rateLimitMax, rateLimitWindowMs } = appConfig;

if (appConfig.nodeEnv === "production" && corsOrigins.includes("*")) {
	throw new Error("CORS_ORIGINS must be set to explicit origins in production");
}

export const createApp = () => {
	const requests = new WeakMap<Request, { id: string; start: number }>();
	const app = new Elysia({ name: "elysia-supabase-template" })
		.onRequest(({ request, set }) => {
			const id = crypto.randomUUID();
			requests.set(request, { id, start: performance.now() });
			set.headers["x-request-id"] = id;
		})
		.onAfterResponse(({ request, route, set, response }) => {
			const meta = requests.get(request);
			if (meta)
				appLogger.request(
					meta.id,
					request.method,
					route ?? "unmatched",
					response instanceof Response
						? response.status
						: Number(set.status ?? 200),
					Math.round(performance.now() - meta.start),
				);
		})
		.onError(({ code, set, error }) => {
			if (error instanceof ApiError)
				return withStatus(set, error.status, error.message);
			if (code === "VALIDATION" && error.type === "response")
				return withStatus(set, 500, "internal server error");
			if (code === "VALIDATION")
				return withStatus(set, 400, "validation failed");
			if (code === "PARSE") return withStatus(set, 400, "invalid request");
			if (code === "NOT_FOUND") return withStatus(set, 404, "not found");
			return withStatus(set, 500, "internal server error");
		})
		.onRequest(async ({ request, server }) => {
			const path = new URL(request.url).pathname;
			if (
				path === "/health" ||
				path === "/ready" ||
				request.method === "OPTIONS"
			)
				return;
			// In-process app.handle tests have no network peer.
			if (!server) return;
			const ip = server.requestIP(request)?.address;
			if (!ip) return jsonError(503, "client address unavailable");
			try {
				if (!(await claimWindow(`api:${ip}`, rateLimitWindowMs, rateLimitMax)))
					return jsonError(429, "too many requests");
				if (
					(path === "/auth/signup" || path === "/auth/signup/") &&
					!(await claimWindow(
						`signup:${ip}`,
						appConfig.signupRateLimitWindowMs,
						appConfig.signupRateLimitMax,
					))
				)
					return jsonError(429, "too many requests");
			} catch {
				return jsonError(503, "rate limiter unavailable");
			}
		})
		.use(docsGuard())
		.use(
			openapi({
				path: "/docs",
				documentation: {
					components: {
						securitySchemes: {
							bearerAuth: {
								type: "http",
								scheme: "bearer",
								bearerFormat: "JWT",
							},
						},
					},
					info: {
						title: "Elysia Supabase API",
						description: "Starter Elysia service with OpenAPI documentation",
						version: "1.0.0",
					},
				},
			}),
		)
		.use(
			cors({
				origin: corsOrigins.length === 1 ? corsOrigins[0] : corsOrigins,
				credentials: true,
				exposeHeaders: ["x-request-id"],
			}),
		)
		.use(securityHeaders())
		.use(responseTransformer())
		.use(
			cron({
				name: "cleanup",
				timezone: "UTC",
				// Daily at midnight
				pattern: "0 0 0 * * *",
				run: async () => {
					try {
						if (!(await claimWindow("cron:cleanup", 86400000, 1))) return;
						const result = await runCleanup();
						appLogger.log(
							`cleanup done: rateLimits=${result.rateLimitsDeleted}`,
							"Cleanup",
						);
					} catch {
						appLogger.error(`cleanup failed`, "Cleanup");
					}
				},
			}),
		)
		.use(
			cron({
				name: "supabase-keepalive",
				timezone: "UTC",
				// Every 10 minutes.
				pattern: "0 */10 * * * *",
				run: async () => {
					try {
						if (!(await claimWindow("cron:keepalive", 600000, 1))) return;
						await pingSupabase();
						appLogger.log("supabase keepalive ping ok", "Keepalive");
					} catch {
						appLogger.error(`supabase keepalive ping failed`, "Keepalive");
					}
				},
			}),
		);

	app.use(systemRouter).use(authRouter).use(emailRouter).use(adminRouter);

	return app;
};
