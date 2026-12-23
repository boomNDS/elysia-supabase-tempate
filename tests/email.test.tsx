import { expect, test } from "bun:test";
import { render, toPlainText } from "@react-email/render";
import WelcomeEmail from "../src/emails/WelcomeEmail";

test("welcome email escapes names and converts HTML to text", async () => {
	const html = await render(<WelcomeEmail name="A & B" />);
	expect(html).toContain("A &amp; B");
	expect(toPlainText(html)).toContain("A & B");
});
