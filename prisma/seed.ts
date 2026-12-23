import { z } from "zod";
import { appConfig } from "../src/config";
import { audit } from "../src/lib/audit";
import { pool } from "../src/lib/prisma";
import { supabaseAdmin } from "../src/lib/supabase";
import { retainAudit } from "../src/services/audit-store";

// Use the same Supabase project and profile store as the authorization guard.
async function seed() {
	const id = z.uuid().safeParse(process.env.SEED_ADMIN_USER_ID);
	if (!id.success)
		throw new Error(
			"Set SEED_ADMIN_USER_ID to the UUID of a verified account.",
		);
	const { data, error } = await supabaseAdmin.auth.admin.getUserById(id.data);
	if (error || !data.user?.email_confirmed_at || data.user.is_anonymous)
		throw new Error("A verified Supabase email account is required.");
	const result = await supabaseAdmin
		.from("profiles")
		.update({
			role: appConfig.adminRole,
			updated_at: new Date().toISOString(),
		})
		.eq("id", id.data)
		.eq("banned", false)
		.select("id")
		.single();
	if (result.error || !result.data)
		throw new Error(
			"Cannot promote this profile. Verify the project, sign in once and check ban status.",
		);
	await retainAudit(
		audit("admin.seed", 200, {
			targetId: result.data.id,
			role: appConfig.adminRole,
		}),
	);
}

if (import.meta.main) {
	try {
		await seed();
	} catch (error) {
		await retainAudit(audit("admin.seed", 500, {}));
		console.error(error instanceof Error ? error.message : "Admin seed failed");
		process.exitCode = 1;
	} finally {
		await pool.end();
	}
}
