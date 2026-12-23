import { Elysia } from "elysia";
import { appConfig } from "../config";
import { authenticate } from "./auth";

export const docsGuard = () => {
	if (appConfig.nodeEnv !== "production") return new Elysia();
	return new Elysia().onRequest(async ({ request }) => {
		const path = new URL(request.url).pathname;
		if (path === "/docs" || path.startsWith("/docs/"))
			await authenticate(request, true);
	});
};
