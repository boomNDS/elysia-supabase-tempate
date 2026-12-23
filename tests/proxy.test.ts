import { expect, test } from "bun:test";
import { clientAddress, trustedNetworks } from "../src/utils/proxy";

const trusted = trustedNetworks(["10.0.0.0/8", "2001:db8::1"]);
test("forwarded headers require trusted peers and stop at the first untrusted hop", () => {
	expect(clientAddress("192.0.2.1", "192.0.2.2", trusted)).toBe("192.0.2.1");
	expect(
		clientAddress("10.0.0.1", "192.0.2.1, 192.0.2.2, 10.0.0.2", trusted),
	).toBe("192.0.2.2");
	expect(clientAddress("::ffff:10.0.0.1", "invalid", trusted)).toBe("10.0.0.1");
	expect(clientAddress("2001:db8::1", "2001:0db8::5", trusted)).toBe(
		"2001:db8::5",
	);
});
