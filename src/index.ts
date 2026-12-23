import cluster, { type Worker } from "node:cluster";
import os from "node:os";
import process from "node:process";
import { appConfig } from "./config";
import { appLogger } from "./lib/logger";
import { startServer } from "./server";

if (cluster.isPrimary) {
	const count = appConfig.workers || os.availableParallelism();
	const active = new Set<Worker>();
	let draining = false;
	let exitCode = 0;
	function spawn() {
		const worker = cluster.fork();
		active.add(worker);
		worker.once("exit", (code, signal) => {
			active.delete(worker);
			if (draining) {
				if (code !== 0) exitCode = 1;
				if (!active.size) process.exit(exitCode);
				return;
			}
			appLogger.warn(
				`Worker ${worker.process.pid} exited (${signal ?? code}); restarting`,
				"Cluster",
			);
			spawn();
		});
	}
	function shutdown() {
		if (draining) return;
		draining = true;
		appLogger.log(`Stopping ${active.size} workers`, "Cluster");
		for (const worker of active) worker.process.kill("SIGTERM");
		setTimeout(() => {
			appLogger.error("Worker shutdown timed out", "Cluster");
			for (const worker of active) worker.process.kill("SIGKILL");
			process.exit(1);
		}, 8000).unref();
	}
	process.on("SIGTERM", shutdown);
	process.on("SIGINT", shutdown);
	for (let i = 0; i < count; i++) spawn();
} else {
	startServer();
}
