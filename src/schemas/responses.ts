import { type TSchema, t } from "elysia";

const failure = <S extends number>(status: S, example: string) =>
	t.Object({
		status: t.Literal(status),
		message: t.String({ example }),
		error: t.Optional(t.String()),
	});

function probeResponses<T extends TSchema>(data: T) {
	return {
		200: t.Object({
			status: t.Integer({ minimum: 200, maximum: 200, example: 200 }),
			message: t.String({ example: "ok" }),
			data,
		}),
		500: failure(500, "internal server error"),
	};
}

function responses<T extends TSchema>(data: T) {
	return {
		...probeResponses(data),
		400: failure(400, "validation failed"),
		413: failure(413, "request body too large"),
		429: failure(429, "too many requests"),
		503: failure(503, "rate limiter unavailable"),
	};
}
function protectedResponses<T extends TSchema>(data: T) {
	return {
		...responses(data),
		401: failure(401, "unauthorized"),
		403: failure(403, "forbidden"),
	};
}

export const mutationHeaders = t.Object(
	{
		"idempotency-key": t.Optional(
			t.String({
				minLength: 1,
				maxLength: 128,
				pattern: "^[A-Za-z0-9._:-]+$",
				description:
					"Use a unique key per operation. Exact retries replay for 24 hours.",
			}),
		),
	},
	{ additionalProperties: true },
);
const mutationResponses = <T extends TSchema>(data: T) => ({
	...protectedResponses(data),
	409: failure(409, "operation pending"),
});

export const bearer = [{ bearerAuth: [] }];
const uuid = t.String({
	format: "uuid",
	example: "64e674d2-5915-4005-b9d2-392ff71395bb",
});
const email = t.String({ example: "alex@example.com" });
// Supabase can add provider-specific metadata to users and sessions.
const user = t.Object(
	{ id: uuid, email: t.Optional(email) },
	{ additionalProperties: true },
);
const profile = t.Object({
	id: uuid,
	name: t.String({ example: "Alex" }),
	role: t.String({ example: "user" }),
	banned: t.Boolean(),
	avatarUrl: t.Nullable(t.String()),
	createdAt: t.String({ format: "date-time" }),
	updatedAt: t.String({ format: "date-time" }),
});
const token = t.String({ minLength: 1, example: "example-token" });
const credentials = {
	accessToken: t.Nullable(token),
	refreshToken: t.Nullable(token),
	user,
	profile,
};
const passwordRecommendations = t.Array(t.String());
const sent = t.Object({ sent: t.Boolean() });
export const contracts = {
	health: probeResponses(
		t.Object({ uptimeMs: t.Integer({ minimum: 0, example: 1250 }) }),
	),
	ready: {
		...probeResponses(t.Object({ ready: t.Boolean({ example: true }) })),
		503: failure(503, "database unavailable"),
	},
	sent: responses(sent),
	email: mutationResponses(sent),
	reset: {
		...responses(t.Object({ passwordRecommendations })),
		401: failure(401, "unauthorized"),
	},
	login: protectedResponses(t.Object(credentials)),
	signup: responses(
		t.Object({
			...credentials,
			passwordRecommendations,
			session: t.Nullable(
				t.Object(
					{
						access_token: token,
						refresh_token: token,
						user,
					},
					{ additionalProperties: true },
				),
			),
		}),
	),
	refresh: protectedResponses(
		t.Object({ accessToken: token, refreshToken: token }),
	),
	profile: mutationResponses(t.Object({ profile })),
	me: protectedResponses(
		t.Object({ session: t.Object({ user, profile, accessToken: token }) }),
	),
	logout: protectedResponses(t.Object({ success: t.Boolean() })),
	list: protectedResponses(
		t.Object({
			profiles: t.Array(profile),
			viewer: user,
			pagination: t.Object({
				page: t.Integer({ minimum: 1 }),
				limit: t.Integer({ minimum: 1, maximum: 100 }),
				hasNext: t.Boolean(),
			}),
		}),
	),
};
