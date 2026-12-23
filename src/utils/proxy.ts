import { BlockList, isIP } from "node:net";

export function trustedNetworks(entries: string[]) {
	const networks = new BlockList();
	for (const entry of entries) {
		const [address, prefix] = entry.split("/");
		if (!address) throw new Error("Empty proxy address");
		const family = isIP(address) === 4 ? "ipv4" : "ipv6";
		if (prefix === undefined) networks.addAddress(address, family);
		else networks.addSubnet(address, Number(prefix), family);
	}
	return networks;
}

function normalize(ip: string) {
	if (isIP(ip) === 4) return ip;
	const host = new URL(`http://[${ip}]`).hostname.slice(1, -1);
	const mapped = /^::ffff:([\da-f]+):([\da-f]+)$/.exec(host);
	if (!mapped) return host;
	const high = Number(`0x${mapped[1]}`),
		low = Number(`0x${mapped[2]}`);
	return [high >> 8, high & 255, low >> 8, low & 255].join(".");
}

export function clientAddress(
	peer: string,
	forwarded: string | null,
	trusted: BlockList,
) {
	const direct = normalize(peer);
	if (!forwarded) return direct;
	let current = direct;
	// Walk toward the client only through configured hops.
	for (const hop of forwarded.split(",").reverse()) {
		if (!trusted.check(current, isIP(current) === 4 ? "ipv4" : "ipv6")) break;
		const address = hop.trim();
		if (!isIP(address) || address.includes("%")) return direct;
		current = normalize(address);
	}
	return current;
}
