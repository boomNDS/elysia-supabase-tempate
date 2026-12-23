import "dotenv/config";
import { envSchema } from "./schema";

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
	for (const issue of parsed.error.issues)
		console.error("Invalid environment variable", issue.path.join("."));
	process.exit(1);
}
export const env = parsed.data;
