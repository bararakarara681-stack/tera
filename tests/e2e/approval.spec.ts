import { expect, test } from "@playwright/test";

test("dwie sesje • konflikt przy zatwierdzeniu nieaktualnej oferty", async ({
	page,
	context,
}) => {
	const { E2E_EMAIL, E2E_PASSWORD } = process.env;
	if (!E2E_EMAIL || !E2E_PASSWORD) throw new Error("Missing E2E configuration");
	await page.goto("/login");
	await page.locator("[name=email]").fill(E2E_EMAIL);
	await page.locator("[name=password]").fill(E2E_PASSWORD);
	await page.locator("button[type=submit]").click();
	await page.getByRole("button", { name: "Dodaj lead" }).click();
	await page
		.getByLabel("Adres posta")
		.fill(`https://www.facebook.com/groups/123/posts/${Date.now()}/`);
	await page.getByLabel("Tytuł zapytania").fill("Szafa zabudowana");
	await page.getByLabel("Opis zapytania").fill("Potrzebna szafa pod skosem.");
	await page.getByRole("button", { name: "Zapisz lead" }).click();
	await page.getByLabel("Wycena od").fill("12000");
	await page.getByLabel("Wycena do").fill("18000");
	await page.getByRole("button", { name: "Przygotuj szkice" }).click();
	const approve = page.getByRole("button", { name: "Zatwierdź ofertę" });
	await expect(approve).toBeEnabled();
	const second = await context.newPage();
	await second.goto(page.url());
	const dm = second.getByLabel("Wiadomość prywatna");
	const text = await dm.inputValue();
	await dm.fill(`${text} Zapraszam.`);
	await second.getByRole("button", { name: "Zapisz zmiany" }).click();
	await expect(second.getByText("Wersja 2", { exact: true })).toBeVisible();
	const stale = page.waitForResponse((r) => r.url().endsWith("/approve"));
	await approve.click();
	expect((await stale).status()).toBe(409);
	await expect(page.getByRole("main").getByRole("alert")).toContainText(
		"Oferta się zmieniła",
	);
	await expect(page.getByLabel("Wiadomość prywatna")).toHaveValue(
		`${text} Zapraszam.`,
	);
	await approve.click();
	await expect(
		page.getByText("Oferta zatwierdzona", { exact: true }),
	).toBeVisible();
});
