import { test, expect } from "@playwright/test";
test("administrator can manage six simulation accounts and stale updates are rejected", async ({
	page,
}) => {
	const { E2E_EMAIL, E2E_PASSWORD } = process.env;
	if (!E2E_EMAIL || !E2E_PASSWORD) throw new Error("Missing test account");
	expect((await page.request.get("/api/accounts")).status()).toBe(401);
	await page.goto("/login");
	await page.locator("[name=email]").fill(E2E_EMAIL);
	await page.locator("[name=password]").fill(E2E_PASSWORD);
	await page.locator("button[type=submit]").click();
	await page.getByRole("link", { name: "Konta", exact: true }).click();
	await expect(
		page.getByRole("heading", { name: "Konta i harmonogram" }),
	).toBeVisible();
	await expect(page.getByRole("form")).toHaveCount(6);
	const url = "/api/accounts/child_05";
	const read = async () =>
		(await (await page.request.get("/api/accounts")).json()).find(
			(a: { code: string }) => a.code === "child_05",
		);
	const { comment_limit, status, stage, participating, dm_limit, revision } =
		await read();
	const original = {
		comment_limit,
		status,
		stage,
		participating,
		dm_limit,
		revision,
	};
	expect(status).toBe("DISABLED");
	expect(
		(
			await page.request.patch(url, {
				data: { ...original, comment_limit: 99 },
			})
		).status(),
	).toBe(422);
	const form = page.getByRole("form", { name: "child_05" });
	try {
		await form
			.getByRole("combobox", { name: "Stan", exact: true })
			.selectOption("ACTIVE");
		await form.getByRole("checkbox").check();
		await form.getByRole("button").click();
		await expect(form.getByText("ACTIVE", { exact: true })).toBeVisible();
		expect((await page.request.patch(url, { data: original })).status()).toBe(
			409,
		);
	} finally {
		const current = await read();
		if (current.revision === revision + 1)
			expect(
				(
					await page.request.patch(url, {
						data: { ...original, revision: current.revision },
					})
				).ok(),
			).toBe(true);
	}
});
