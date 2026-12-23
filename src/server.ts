import { createApp } from "./app";
import { appConfig } from "./config";
import { appLogger } from "./lib/logger";
import { pool, prisma } from "./lib/prisma";

export const startServer = (port = appConfig.port) => {
	const app = createApp().listen(port, ({ hostname, port }) => {
		appLogger.log(`Elysia listening on http://${hostname}:${port}`, "Server");
	});
	let draining = false;
	const shutdown = async () => {
		if (draining) return;
		draining = true;
		appLogger.log("Draining requests", "Server");
		try {
			await app.stop(false);
			await prisma.$disconnect();
			await pool.end();
			appLogger.log("Worker stopped", "Server");
			process.exit(0);
		} catch {
			appLogger.error("Worker shutdown failed", "Server");
			process.exit(1);
		}
	};
	process.on("SIGTERM", shutdown);
	process.on("SIGINT", shutdown);
	return app;
};

if (import.meta.main) startServer();
