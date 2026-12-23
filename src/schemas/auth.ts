import { t } from "elysia";
import { appConfig } from "../config";

export const loginSchema = t.Object({
	email: t.String({ format: "email", example: "alex@example.com" }),
	password: t.String({ writeOnly: true, minLength: 6 }),
});

export const signupSchema = t.Object({
	email: t.String({ format: "email", example: "alex@example.com" }),
	password: t.String({
		writeOnly: true,
		minLength: appConfig.signupMinPasswordLength,
	}),
	name: t.String({ minLength: 1, example: "Alex" }),
});

export const magicLinkSchema = t.Object({
	email: t.String({ format: "email", example: "alex@example.com" }),
});

export const forgotPasswordSchema = t.Object({
	email: t.String({ format: "email", example: "alex@example.com" }),
});

export const resetPasswordSchema = t.Object({
	tokenHash: t.String({ minLength: 10, maxLength: 512, writeOnly: true }),
	password: t.String({
		writeOnly: true,
		minLength: appConfig.signupMinPasswordLength,
	}),
});

export const updateProfileSchema = t.Object({
	name: t.Optional(t.String({ minLength: 1 })),
	avatarUrl: t.Optional(t.String({ minLength: 1 })),
});

export const refreshSchema = t.Object({
	refreshToken: t.String({ minLength: 1 }),
});
