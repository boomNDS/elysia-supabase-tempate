export function timedFetch(timeoutMs: number) {
	const wrapped = (input: RequestInfo | URL, init?: RequestInit) => {
		const original =
			init?.signal ?? (input instanceof Request ? input.signal : undefined);
		const deadline = AbortSignal.timeout(timeoutMs);
		const signal = original ? AbortSignal.any([original, deadline]) : deadline;
		return fetch(input, { ...init, signal });
	};
	return Object.assign(wrapped, { preconnect: fetch.preconnect });
}
