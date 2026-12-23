import { Elysia } from "elysia";

import { sendEmailSchema } from "../schemas/email";
import { sendWelcomeEmail } from "../services/email";
import { ApiError } from "../utils/api-error";
import { requireAdmin } from "../utils/auth";
export const emailRouter = new Elysia({ name: "emailRoutes" })
	.use(requireAdmin())
	.post(
		"/email/send",
		async ({ body }) => {
			try {
				await sendWelcomeEmail(body.to, body.name);
			} catch {
				throw new ApiError(400, "failed to send email");
			}

			return { sent: true };
		},
		{
			body: sendEmailSchema,
			detail: {
				summary: "Send welcome email via Resend using React Email template",
				tags: ["email"],
			},
		},
	);
