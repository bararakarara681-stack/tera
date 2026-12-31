import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import sharp from "sharp";
import { sql } from "../../shared/db";
import { photoPath } from "../../worker/portfolio/storage";

test("prywatny projekt, zdjęcie, tagi i wycofanie zgody", async ({ page }) => {
	const { E2E_EMAIL, E2E_PASSWORD } = process.env;
	if (!E2E_EMAIL || !E2E_PASSWORD || process.env.LLM_API_KEY)
		throw Error("Use an offline test environment");
	const name = "Galeria " + randomUUID();
	await page.goto("/login");
	await page.locator("[name=email]").fill(E2E_EMAIL);
	await page.locator("[name=password]").fill(E2E_PASSWORD);
	await page.locator("button[type=submit]").click();
	await page.getByRole("link", { name: "Portfolio" }).click();
	await page.getByLabel("Nazwa realizacji").fill(name);
	await page.getByLabel("Kategoria").fill("Regał");
	try {
		await page.getByRole("button", { name: "Dodaj realizację" }).click();
		const section = page.locator("section").filter({ hasText: name });
		await expect(section.getByText("Prywatna", { exact: true })).toBeVisible();
		const buffer = await sharp({
			create: {
				width: 80,
				height: 70,
				channels: 3,
				background: "#" + randomUUID().slice(0, 6),
			},
		})
			.png()
			.toBuffer();
		await section
			.locator("input[type=file]")
			.setInputFiles({ name: "test.png", mimeType: "image/png", buffer });
		await expect(section.locator("img")).toHaveJSProperty("naturalWidth", 80);
		await section.locator("[name=features]").fill("skosy, zaoblenia");
		await section.getByText("Zapisz tagi").click();
		await expect(page.getByText("Zapisano tagi.")).toBeVisible();
		await section.getByText("Zezwól na publikację").click();
		await section.getByText("Wycofaj zgodę").click();
		await expect(section.getByText("Prywatna", { exact: true })).toBeVisible();
	} finally {
		const photos =
			await sql`select file_path from project_photos p join studio_projects s on s.id=p.project_id where s.name=${name}`;
		await sql`delete from studio_projects where name=${name}`;
		for (const p of photos) await unlink(photoPath(p.file_path));
	}
});
