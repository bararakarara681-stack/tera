import { randomUUID } from "node:crypto";
import { hash } from "bcryptjs";
import { expect, test } from "@playwright/test";
import { sql } from "../../shared/db";

test("operator widzi symulacje bez raportu kosztów AI", async ({ page }) => {
	const email = `${randomUUID()}@example.test`;
	const password = randomUUID();
	const [user] =
		await sql`insert into users(email,password_hash,role) values(${email},${await hash(password, 10)},'OPERATOR') returning id`;
	try {
		await page.goto("/login");
		await page.locator("[name=email]").fill(email);
		await page.locator("[name=password]").fill(password);
		await page.locator("button[type=submit]").click();
		await page.getByRole("link", { name: "Pulpit" }).click();
		await expect(
			page.getByRole("heading", { name: "Symulacje z ostatnich 7 dni" }),
		).toBeVisible();
		await expect(
			page.getByRole("heading", {
				name: "Przygotowanie ofert z ostatnich 7 dni",
			}),
		).toHaveCount(0);
	} finally {
		await sql`delete from users where id=${user.id}`;
	}
});
