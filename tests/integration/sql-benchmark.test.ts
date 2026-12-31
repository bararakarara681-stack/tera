import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";

test("pomiar SQL porównuje plany z tą samą liczbą dopuszczonych zdjęć po wykluczeniu ostatnich użyć", () => {
	const output = execFileSync(
		process.execPath,
		["--import", "tsx", "scripts/benchmark.ts", "--sql"],
		{ encoding: "utf8" },
	);
	const results = output
		.trim()
		.split("\n")
		.map((line) => JSON.parse(line));
	expect(results.map((result) => result.phase)).toEqual(["before", "after"]);
	expect(results[0].indexBytes).toBe(0);
	expect(results[1].indexBytes).toBeGreaterThan(0);
	for (const result of results) {
		expect(result.executionMs.count).toBe(100);
		expect(result.rows).toBe(990);
		expect(result.sharedHit + result.sharedRead).toBeGreaterThan(0);
		expect(result.executionMs.p95).toBeGreaterThanOrEqual(
			result.executionMs.p50,
		);
		expect(result.historyScan).toBeTruthy();
	}
}, 30000);
