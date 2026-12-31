import { expect, test } from "@playwright/test";

test("panel wymaga sesji", async ({ page }) => {
	expect((await page.request.get("/api/leads")).status()).toBe(401);
	await page.goto("/leads");
	await expect(page).toHaveURL(/\/login/);
});

test("użytkownik dodaje, filtruje i pomija zapytanie z powodem", async ({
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

test("syntetyczny Discord • podgląd pokazuje wyłącznie poprawną wycenę", async ({
	page,
}) => {
	const { E2E_EMAIL, E2E_PASSWORD } = process.env;
	if (!E2E_EMAIL || !E2E_PASSWORD) throw new Error("Missing E2E configuration");
	const { sql } = await import("../../shared/db");
	const { receive } = await import("../../worker/discord/client");
	const { default: cases } = await import("../../docs/przyklady/discord.json", {
		with: { type: "json" },
	});
	const group = String(Date.now());
	const message = structuredClone(cases[0].message);
	message.id = group;
	message.content = "https://facebook.com/groups/" + group + "/posts/20/";
	message.embeds[0].description = "Koszt produkcji: wewnętrzny";
	try {
		const result = await receive(
			message,
			"100",
			new Date("2026-01-12T09:18:00Z"),
		);
		if (result.kind !== "created") throw new Error("Expected single lead");
		await page.goto("/login");
		await page.locator("[name=email]").fill(E2E_EMAIL);
		await page.locator("[name=password]").fill(E2E_PASSWORD);
		await page.locator("button[type=submit]").click();
		await page.waitForURL("**/leads");
		await page.goto("/leads/" + result.id);
		await expect(page.locator(".offer")).toContainText("12 000–24 000 zł");
		await expect(page.locator(".offer")).not.toContainText("Koszt produkcji");
		await expect(page.locator(".internal")).toContainText("wewnętrzny");
		expect(
			await (
				await page.request.get(
					"/api/leads?fb_group_id=" + group + "&status=SKIPPED",
				)
			).json(),
		).toEqual([]);
	} finally {
		await sql`delete from audit_logs where lead_id in (select id from leads where fb_group_id=${group})`;
		await sql`delete from leads where fb_group_id=${group}`;
	}
});
