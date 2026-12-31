import { defineConfig } from "vitest/config";

const report = process.env.STUDIO_VITEST_REPORT;
export default defineConfig({
	test: report
		? { reporters: ["default", "json"], outputFile: { json: report } }
		: {},
});
