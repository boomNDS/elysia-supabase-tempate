import { Elysia } from "elysia";
import { sendEmailSchema } from "../schemas/email";
import { bearer, contracts, mutationHeaders } from "../schemas/responses";
import { sendWelcomeEmail } from "../services/email";
import { idempotent } from "../services/idempotency";
import { ApiError } from "../utils/api-error";
import { requireAdmin } from "../utils/auth";
import { ok } from "../utils/response";
export const emailRouter = new Elysia({ name: "emailRoutes" })
	.use(requireAdmin())
	.post(
		"/email/send",
		async ({ body, headers, session }) =>
			ok(
				await idempotent(
					headers["idempotency-key"],
					session.user.id,
					"admin.send_email",
					[body.to, body.name],
					async (providerKey) => {
						try {
							await sendWelcomeEmail(body.to, body.name, providerKey);
						} catch {
							throw new ApiError(400, "failed to send email");
						}

						return { sent: true };
					},
				),
			),
		{
			headers: mutationHeaders,
			response: contracts.email,
			body: sendEmailSchema,
			detail: {
				security: bearer,
				summary: "Send welcome email via Resend using React Email template",
				tags: ["email"],
			},
		},
	);
