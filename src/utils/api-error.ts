// Only use public messages here. Unexpected exceptions are redacted by onError.
export class ApiError extends Error {
	constructor(
		readonly status: 400 | 401 | 403 | 404 | 429 | 500 | 503,
		message: string,
	) {
		super(message);
	}
}
