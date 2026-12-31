import { expect, test } from "@playwright/test";

test("administrator zatrzymuje kolejkę i sprawdza dziennik", async ({
	page,
}) => {
	const { E2E_EMAIL, E2E_PASSWORD } = process.env;
	if (!E2E_EMAIL || !E2E_PASSWORD) throw new Error("Missing E2E configuration");
	await page.goto("/login");
	await page.locator("[name=email]").fill(E2E_EMAIL);
	await page.locator("[name=password]").fill(E2E_PASSWORD);
	await page.locator("button[type=submit]").click();
	await page.getByRole("link", { name: "Ustawienia" }).click();
	await expect(
		page.getByRole("button", { name: "Wstrzymaj kolejkę" }),
	).toBeVisible();
	try {
		await page.getByRole("button", { name: "Wstrzymaj kolejkę" }).click();
		await expect(
			page.getByRole("button", { name: "Wznów kolejkę" }),
		).toBeVisible();
		await page.getByRole("link", { name: "Pulpit" }).click();
		await expect(
			page.getByRole("heading", { name: "Pulpit studia" }),
		).toBeVisible();
		await expect(
			page.getByRole("heading", { name: "Symulacje z ostatnich 7 dni" }),
		).toBeVisible();
		await expect(
			page.getByRole("heading", {
				name: "Przygotowanie ofert z ostatnich 7 dni",
			}),
		).toBeVisible();
		await expect(
			page.getByRole("alert").filter({ hasText: "Kolejka wstrzymana" }),
		).toBeVisible();
		await page.getByRole("link", { name: "Dziennik", exact: true }).click();
		await page.getByLabel("Poziom").selectOption("SECURITY");
		await page.getByRole("button", { name: "Filtruj" }).click();
		await expect(page).toHaveURL(/level=SECURITY/);
		await expect(
			page.getByRole("cell", { name: "INFO", exact: true }),
		).toHaveCount(0);
		await expect(page.getByText("KILL_SWITCH_ON").first()).toBeVisible();
	} finally {
		expect(
			(
				await page.request.post("/api/system/kill-switch", {
					data: { global_kill_switch: false },
				})
			).ok(),
		).toBe(true);
	}
});
