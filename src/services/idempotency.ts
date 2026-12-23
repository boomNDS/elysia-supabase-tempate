import { createHash } from "node:crypto";
import { pool } from "../lib/prisma";
import { ApiError } from "../utils/api-error";

type Operation = "admin.set_role" | "admin.send_email" | "profile.update";
type Receipt<T> = { data: T } | { status: ApiError["status"]; message: string };

function digest(parts: readonly (string | undefined)[]) {
	return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

// Reserve before external I/O. A worker crash leaves a pending receipt until expiry.
export async function idempotent<T extends object>(
	key: string | undefined,
	actor: string,
	operation: Operation,
	fields: readonly (string | undefined)[],
	run: (providerKey?: string) => Promise<T>,
): Promise<T> {
	if (key === undefined) return run();
	const scope = digest([actor, operation, key]);
	const fingerprint = digest(fields);
	const claim = await pool.query(
		`INSERT INTO mutation_receipt (scope,fingerprint,expires_at)
 VALUES ($1,$2,now()+interval '24 hours')
 ON CONFLICT(scope) DO UPDATE SET fingerprint=excluded.fingerprint,
 result=NULL, expires_at=excluded.expires_at
 WHERE mutation_receipt.expires_at<=now()`,
		[scope, fingerprint],
	);
	if (!claim.rowCount) {
		const { rows } = await pool.query<{
			fingerprint: string;
			result: Receipt<T> | null;
		}>("SELECT fingerprint,result FROM mutation_receipt WHERE scope=$1", [
			scope,
		]);
		const previous = rows[0];
		if (!previous || previous.fingerprint !== fingerprint)
			throw new ApiError(409, "idempotency key reused with different input");
		if (!previous.result) throw new ApiError(409, "operation pending");
		if ("data" in previous.result) return previous.result.data;
		throw new ApiError(previous.result.status, previous.result.message);
	}
	let result: Receipt<T>;
	try {
		result = { data: await run(scope) };
	} catch (error) {
		const failure =
			error instanceof ApiError
				? error
				: new ApiError(500, "internal server error");
		result = { status: failure.status, message: failure.message };
	}
	await pool.query(
		"UPDATE mutation_receipt SET result=$2::jsonb WHERE scope=$1 AND fingerprint=$3",
		[scope, JSON.stringify(result), fingerprint],
	);
	if ("data" in result) return result.data;
	throw new ApiError(result.status, result.message);
}
