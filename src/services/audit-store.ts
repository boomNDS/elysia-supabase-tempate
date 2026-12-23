import { appConfig } from "../config";
import type { audit } from "../lib/audit";
import { appLogger } from "../lib/logger";
import { pool } from "../lib/prisma";

// A failed audit write must not cause the client to repeat a completed mutation.
export async function retainAudit(record: ReturnType<typeof audit>) {
	try {
		const query = {
			text: "INSERT INTO audit_event (event) VALUES ($1::jsonb)",
			values: [JSON.stringify(record)],
			query_timeout: 2000,
		};
		await pool.query(query);
	} catch {
		appLogger.error(
			"Could not persist audit event; stdout copy retained",
			"Audit",
		);
	}
}
export async function pruneAudit() {
	const result = await pool.query(
		"DELETE FROM audit_event WHERE created_at < now() - make_interval(days => $1)",
		[appConfig.auditRetentionDays],
	);
	return result.rowCount ?? 0;
}
