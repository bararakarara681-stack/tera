import { expect, test } from "vitest";
import { loadEnv } from "../shared/env";
const base = {
	DATABASE_URL: "postgres://localhost/db",
	REDIS_URL: "redis://localhost",
};
test("rejects missing database and redacts invalid secrets", () => {
	expect(() =>
		loadEnv("web", { ...base, DATABASE_URL: "private-data" }),
	).toThrow(/^Invalid configuration: DATABASE_URL, AUTH_SECRET, AUTH_URL$/);
	expect(() => loadEnv("worker", { REDIS_URL: base.REDIS_URL })).toThrow(
		/DATABASE_URL/,
	);
});
test("allows offline worker but rejects incomplete Discord settings", () => {
	expect(loadEnv("worker", base).DATABASE_URL).toBe(base.DATABASE_URL);
	expect(() =>
		loadEnv("worker", { ...base, DISCORD_BOT_TOKEN: "sensitive" }),
	).toThrow(/DISCORD_CHANNEL_ID/);
});
test("odrzuca nieprawidłowy cennik bez ujawniania wartości", () => {
	expect(() =>
		loadEnv("worker", {
			...base,
			AI_RATES_USD_PER_MILLION: '{"private":{"input":-1,"output":0}}',
		}),
	).toThrow(/^Invalid configuration: AI_RATES_USD_PER_MILLION$/);
});
test("odrzuca ujemne, ułamkowe i zbyt długie czasy pamięci wektorów", () => {
	for (const value of ["-1", "1.5", "86401", "private"]) {
		expect(() =>
			loadEnv("worker", { ...base, EMBEDDING_CACHE_TTL_SECONDS: value }),
		).toThrow(/^Invalid configuration: EMBEDDING_CACHE_TTL_SECONDS$/);
	}
});
