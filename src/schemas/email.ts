import { t } from "elysia";

export const sendEmailSchema = t.Object({
	to: t.String({ format: "email", example: "alex@example.com" }),
	name: t.Optional(t.String({ minLength: 1 })),
});
