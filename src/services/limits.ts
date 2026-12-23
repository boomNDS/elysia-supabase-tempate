import { pool } from "../lib/prisma";

// Database time keeps fixed windows consistent across workers and hosts.
// The conflict predicate and increment run under the same row lock.
export async function claimWindow(key: string, windowMs: number, max: number) {
	if (
		!Number.isSafeInteger(windowMs) ||
		windowMs <= 0 ||
		!Number.isSafeInteger(max) ||
		max <= 0
	)
		throw new Error("Invalid rate limit configuration");
	const query = {
		text: `INSERT INTO rate_limit ("key",count,"lastRequest")
 VALUES ($1 || ':' || floor(extract(epoch from statement_timestamp()) * 1000 / $2::numeric)::text,
 1, floor(extract(epoch from statement_timestamp()))::integer)
 ON CONFLICT ("key") DO UPDATE SET count = rate_limit.count + 1,
 "lastRequest" = EXCLUDED."lastRequest"
 WHERE rate_limit.count < $3`,
		values: [key, windowMs, max],
		query_timeout: 2000,
	};
	const result = await pool.query(query);
	return result.rowCount === 1;
}
