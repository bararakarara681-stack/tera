import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

export default defineConfig({
	testDir: "./tests/e2e",
	workers: 1,
	use: {
		baseURL: process.env.BASE_URL ?? "http://localhost:3000",
		launchOptions: {
			executablePath:
				process.env.CHROMIUM_PATH ??
				(existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
		},
	},
});
