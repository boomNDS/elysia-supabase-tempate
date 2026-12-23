import { appConfig } from "../config";
import { pool } from "../lib/prisma";

// Database time keeps fixed windows consistent across workers and hosts.
// The conflict predicate and increment run under the same row lock.
async function retryAfter(key: string, windowMs: number, max: number) {
	if (
		!Number.isSafeInteger(windowMs) ||
		windowMs <= 0 ||
		!Number.isSafeInteger(max) ||
		max <= 0
	)
		throw new Error("Invalid rate limit configuration");
	const query = {
		text: `WITH claimed AS (INSERT INTO rate_limit ("key",count,"lastRequest")
 VALUES ($1 || ':' || floor(extract(epoch from statement_timestamp()) * 1000 / $2::numeric)::text,
 1, floor(extract(epoch from statement_timestamp()))::integer)
 ON CONFLICT ("key") DO UPDATE SET count = rate_limit.count + 1,
 "lastRequest" = EXCLUDED."lastRequest"
 WHERE rate_limit.count < $3 RETURNING 1)
 SELECT CASE WHEN EXISTS (SELECT FROM claimed) THEN 0 ELSE
 ceil(($2::numeric - mod(extract(epoch from statement_timestamp()) * 1000, $2::numeric))/1000)::int
 END AS retry_after`,
		values: [key, windowMs, max],
		query_timeout: 2000,
	};
	const { rows } = await pool.query<{ retry_after: number }>(query);
	const result = rows[0];
	if (!result) throw new Error("Missing rate-limit decision");
	return result.retry_after;
}

export async function claimWindow(key: string, windowMs: number, max: number) {
	return (await retryAfter(key, windowMs, max)) === 0;
}

const limits = new Map<string, [number, number]>([
	[
		"/auth/signup",
		[appConfig.signupRateLimitWindowMs, appConfig.signupRateLimitMax],
	],
	[
		"/auth/login",
		[appConfig.authRateLimitWindowMs, appConfig.loginRateLimitMax],
	],
	[
		"/auth/forgot-password",
		[appConfig.authRateLimitWindowMs, appConfig.recoveryRateLimitMax],
	],
	[
		"/auth/reset-password",
		[appConfig.authRateLimitWindowMs, appConfig.recoveryRateLimitMax],
	],
	[
		"/auth/magic-link",
		[appConfig.authRateLimitWindowMs, appConfig.magicLinkRateLimitMax],
	],
]);

export async function requestRetryAfter(ip: string, path: string) {
	const globalDelay = await retryAfter(
		`api:${ip}`,
		appConfig.rateLimitWindowMs,
		appConfig.rateLimitMax,
	);
	if (globalDelay) return globalDelay;
	const endpoint = path.replace(/\/$/, "");
	const limit = limits.get(endpoint);
	if (!limit) return 0;
	const key = endpoint.slice("/auth/".length);
	return retryAfter(`${key}:${ip}`, limit[0], limit[1]);
}
