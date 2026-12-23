import { cors } from "@elysiajs/cors";
import { cron } from "@elysiajs/cron";
import { openapi } from "@elysiajs/openapi";
import { Elysia } from "elysia";
import { appConfig } from "./config";
import { auditRequest } from "./lib/audit";
import { appLogger } from "./lib/logger";
import { adminRouter } from "./routes/admin.routes";
import { authRouter } from "./routes/auth.routes";
import { emailRouter } from "./routes/email.routes";
import { systemRouter } from "./routes/system.routes";
import { retainAudit } from "./services/audit-store";
import { runCleanup } from "./services/cleanup";
import { pingSupabase } from "./services/keepalive";
import { claimWindow, requestRetryAfter } from "./services/limits";
import { ApiError } from "./utils/api-error";
import { oversized } from "./utils/body-limit";
import { docsGuard } from "./utils/docs-guard";
import { clientAddress, trustedNetworks } from "./utils/proxy";
import { jsonError, responseTransformer, withStatus } from "./utils/response";
import { securityHeaders } from "./utils/security";

const { corsOrigins } = appConfig;
const trusted = trustedNetworks(appConfig.trustedProxies);

export const createApp = () => {
	const requests = new WeakMap<Request, { id: string; start: number }>();
	const app = new Elysia({
		name: "elysia-supabase-template",
		serve: { maxRequestBodySize: appConfig.maxBodyBytes },
	})
		.onRequest(({ request, set }) => {
			const id = crypto.randomUUID();
			requests.set(request, { id, start: performance.now() });
			set.headers["x-request-id"] = id;
		})
		.onAfterResponse(async ({ request, route, set, response, server }) => {
			const meta = requests.get(request);
			if (!meta) return;
			const status =
				response instanceof Response
					? response.status
					: Number(set.status ?? 200);
			const record = auditRequest(request, meta.id, route ?? "", status);
			appLogger.request(
				meta.id,
				request.method,
				route ?? "unmatched",
				status,
				Math.round(performance.now() - meta.start),
			);
			if (server && record) await retainAudit(record);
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
		.use(
			cors({
				origin: corsOrigins.length === 1 ? corsOrigins[0] : corsOrigins,
				credentials: true,
				exposeHeaders: ["x-request-id", "retry-after"],
			}),
		)
		.use(securityHeaders())
		.onRequest(async ({ request, server }) => {
			if (await oversized(request, appConfig.maxBodyBytes, Boolean(server)))
				return jsonError(413, "request body too large");
			const path = new URL(request.url).pathname;
			if (
				path === "/health" ||
				path === "/ready" ||
				request.method === "OPTIONS"
			)
				return;
			// In-process app.handle tests have no network peer.
			if (!server) return;
			const peer = server.requestIP(request)?.address;
			if (!peer) return jsonError(503, "client address unavailable");
			try {
				const ip = clientAddress(
					peer,
					request.headers.get("x-forwarded-for"),
					trusted,
				);
				const seconds = await requestRetryAfter(ip, path);
				if (seconds) {
					const response = jsonError(429, "too many requests");
					response.headers.set("Retry-After", String(seconds));
					return response;
				}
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
