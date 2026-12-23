const levels = ["debug", "info", "warn", "error", "silent"];
const threshold = Math.max(0, levels.indexOf(process.env.LOG_LEVEL ?? "info"));
function write(level: string, fields: Record<string, unknown>) {
	if (levels.indexOf(level) < threshold) return;
	console.log(
		JSON.stringify({
			time: new Date().toISOString(),
			level,
			pid: process.pid,
			...fields,
		}),
	);
}
export const appLogger = {
	log: (message: string, context: string) =>
		write("info", { context, message }),
	warn: (message: string, context: string) =>
		write("warn", { context, message }),
	error: (message: string, context: string) =>
		write("error", { context, message }),
	request: (
		requestId: string,
		method: string,
		route: string,
		status: number,
		durationMs: number,
	) =>
		write(status >= 500 ? "error" : status >= 400 ? "warn" : "info", {
			requestId,
			method,
			route,
			status,
			durationMs,
		}),
};
