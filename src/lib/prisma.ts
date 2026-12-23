import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import pg from "pg";
import { appConfig } from "../config";
import { appLogger } from "./logger";

function connect() {
	const pool = new pg.Pool({
		connectionString: appConfig.databaseUrl,
		max: appConfig.poolMax,
		idleTimeoutMillis: appConfig.poolIdleMs,
		connectionTimeoutMillis: appConfig.connectTimeoutMs,
	});
	pool.on("error", () =>
		appLogger.error("Idle PostgreSQL connection failed", "Database"),
	);
	const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
	return { pool, prisma };
}

declare global {
	var __database: ReturnType<typeof connect> | undefined;
}

// Reuse both handles together on development reloads.
const database = globalThis.__database ?? connect();
if (appConfig.nodeEnv !== "production") globalThis.__database = database;
export const { pool, prisma } = database;
