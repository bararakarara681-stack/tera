import { expect, test } from "@playwright/test";

test("panel wymaga sesji", async ({ page }) => {
	expect((await page.request.get("/api/leads")).status()).toBe(401);
	await page.goto("/leads");
	await expect(page).toHaveURL(/\/login/);
});

test("operator dodaje, filtruje i pomija zapytanie z powodem", async ({
	page,
}) => {
	const { E2E_EMAIL, E2E_PASSWORD } = process.env;
	if (!E2E_EMAIL || !E2E_PASSWORD)
		throw new Error(
			"Utwórz użytkownika testowego i ustaw E2E_EMAIL oraz E2E_PASSWORD",
		);
	const id = Date.now();
	const name = `Test zabudowy ${id}`;
	await page.goto("/login");
	await page.locator("[name=email]").fill(E2E_EMAIL);
	await page.locator("[name=password]").fill(E2E_PASSWORD);
	await page.locator("button[type=submit]").click();
	await page.getByRole("button", { name: "Dodaj lead" }).click();
	await page
		.getByLabel("Adres posta")
		.fill(`https://www.facebook.com/groups/101/posts/${id}/`);
	await page.getByLabel("Tytuł zapytania").fill(name);
	await page
		.getByLabel("Opis zapytania")
		.fill("Szafa pod skosem z siedziskiem");
	await page.getByRole("button", { name: "Zapisz lead" }).click();
	await expect(page.getByRole("heading", { name })).toBeVisible();
	await expect(
		page.getByRole("heading", { name: "Dane wewnętrzne" }),
	).toBeVisible();
	await expect(
		page.getByRole("heading", { name: "Oferta dla klienta" }),
	).toBeVisible();
	const list = await page.request.get("/api/leads");
	expect(list.status()).toBe(200);
	const rows = await list.json();
	expect(rows).toContainEqual(expect.objectContaining({ jobTitle: name }));
	for (const row of rows) {
		expect(
			Object.keys(row).filter((k) =>
				/productioncost|costbreakdown|rawembed|extrafields/i.test(k),
			),
		).toEqual([]);
	}
	await page.getByLabel("Powód pominięcia").fill("Test panelu");
	await page.getByRole("button", { name: "Pomiń lead" }).click();
	await expect(page.getByText("Pominięty", { exact: true })).toBeVisible();
	await page.getByRole("link", { name: "Wszystkie leady" }).click();
	await page.getByPlaceholder("Szukaj po tytule lub lokalizacji").fill(name);
	await page.getByLabel("Status", { exact: true }).selectOption("SKIPPED");
	await expect(page.getByRole("link", { name })).toBeVisible();
	await page.getByRole("button", { name: "Wyloguj" }).click();
	await expect(page).toHaveURL(/\/login/);
});
