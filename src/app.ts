import { cors } from "@elysiajs/cors";
import { cron } from "@elysiajs/cron";
import { openapi } from "@elysiajs/openapi";
import { Elysia } from "elysia";

import { rateLimit } from "elysia-rate-limit";
import { appConfig } from "./config";
import { appLogger } from "./lib/logger";
import { adminRouter } from "./routes/admin.routes";
import { authRouter } from "./routes/auth.routes";
import { emailRouter } from "./routes/email.routes";
import { systemRouter } from "./routes/system.routes";
import { runCleanup } from "./services/cleanup";
import { pingSupabase } from "./services/keepalive";
import { docsGuard } from "./utils/docs-guard";
import { responseTransformer, withStatus } from "./utils/response";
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
			if (error instanceof Response) return error;
			if (code === "VALIDATION")
				return withStatus(set, 400, "validation failed");
			if (code === "PARSE") return withStatus(set, 400, "invalid request");
			if (code === "NOT_FOUND") return withStatus(set, 404, "not found");
			return withStatus(set, 500, "internal server error");
		})
		.use(docsGuard())
		.use(
			openapi({
				path: "/docs",
				documentation: {
					info: {
						title: "Buddy API",
						description: "Starter Elysia service with OpenAPI documentation",
						version: "1.0.0",
					},
				},
				exclude: {
					paths: ["/auth/*"],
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
		.use(
			rateLimit({
				duration: rateLimitWindowMs,
				max: rateLimitMax,
				errorResponse: "Too many requests, slow down.",
				countFailedRequest: false,
			}),
		)
		.use(securityHeaders())
		.use(responseTransformer())
		.use(
			cron({
				name: "cleanup",
				// Daily at midnight
				pattern: "0 0 0 * * *",
				run: async () => {
					try {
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
				// Every 10 minutes.
				pattern: "0 */10 * * * *",
				run: async () => {
					try {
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
