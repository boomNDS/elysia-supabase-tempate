import { Elysia } from "elysia";
import { sendEmailSchema } from "../schemas/email";
import { bearer, contracts } from "../schemas/responses";
import { sendWelcomeEmail } from "../services/email";
import { ApiError } from "../utils/api-error";
import { requireAdmin } from "../utils/auth";
import { ok } from "../utils/response";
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

			return ok({ sent: true });
		},
		{
			response: contracts.email,
			body: sendEmailSchema,
			detail: {
				security: bearer,
				summary: "Send welcome email via Resend using React Email template",
				tags: ["email"],
			},
		},
	);
