import { expect, test } from "bun:test";
import { timedFetch } from "../src/lib/timed-fetch";

test("outbound requests respect both the deadline and caller cancellation", async () => {
	const server = Bun.serve({
		hostname: "127.0.0.1",
		port: 0,
		async fetch() {
			await Bun.sleep(500);
			return new Response("late");
		},
	});
	try {
		await expect(timedFetch(30)(server.url)).rejects.toThrow();
		await expect(
			timedFetch(1000)(server.url, { signal: AbortSignal.abort() }),
		).rejects.toThrow();
	} finally {
		await server.stop(true);
	}
});
