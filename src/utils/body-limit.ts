// Bun enforces the transport ceiling. Also check requests dispatched directly
// through app.handle(), including streams without a Content-Length header.
export async function oversized(
	request: Request,
	maxBytes: number,
	network: boolean,
) {
	if (Number(request.headers.get("content-length")) > maxBytes) return true;
	if (network || !request.body) return false;
	const reader = request.clone().body?.getReader();
	if (!reader) return false;
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) return false;
		size += value.byteLength;
		if (size > maxBytes) {
			void reader.cancel();
			return true;
		}
	}
}
