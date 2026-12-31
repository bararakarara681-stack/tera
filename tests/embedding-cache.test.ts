import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { embed } from "../shared/ai";
import { measureModels } from "../shared/model-usage";

function vector(value: number) {
	return Response.json({
		usage: { prompt_tokens: 20 },
		data: [{ embedding: Array(1536).fill(value) }],
	});
}
const send = vi.fn();
beforeEach(() => {
	vi.stubGlobal(
		"fetch",
		send.mockReset().mockImplementation(async () => vector(1)),
	);
	vi.stubEnv("LLM_API_KEY", "fake");
	vi.stubEnv("EMBEDDING_MODEL", "test-vector");
	vi.stubEnv("EMBEDDING_CACHE_TTL_SECONDS", "10");
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
});

test("łączy jednoczesne wywołania, zwraca osobne kopie i rozlicza tylko jedno żądanie", async () => {
	const save = vi.fn();
	await measureModels(async () => {
		const [a, b] = await Promise.all([embed("A"), embed("A")]);
		a[0] = 42;
		expect(b[0]).toBe(1);
		expect((await embed("A"))[0]).toBe(1);
	}, save);
	expect(send).toHaveBeenCalledTimes(1);
	expect(save).toHaveBeenCalledWith(
		expect.objectContaining({ calls: 1, input: 20, reused: 2 }),
	);
});
test("oddziela dokładną treść, model i wersję oraz respektuje tryb offline", async () => {
	await embed("B");
	await embed("B ");
	vi.stubEnv("EMBEDDING_MODEL", "test-next");
	await embed("B");
	vi.stubEnv("EMBEDDING_CACHE_VERSION", "2");
	await embed("B");
	await embed("B");
	vi.stubEnv("LLM_API_KEY", "");
	await expect(embed("B")).rejects.toThrow("MODEL_DISABLED");
	expect(send).toHaveBeenCalledTimes(4);
});
test("po wygaśnięciu pobiera ponownie, TTL równy zero wyłącza pamięć", async () => {
	vi.useFakeTimers();
	await embed("C");
	await vi.advanceTimersByTimeAsync(9999);
	await embed("C");
	expect(send).toHaveBeenCalledTimes(1);
	await vi.advanceTimersByTimeAsync(1);
	await embed("C");
	vi.stubEnv("EMBEDDING_CACHE_TTL_SECONDS", "0");
	await Promise.all([embed("C"), embed("C")]);
	expect(send).toHaveBeenCalledTimes(4);
});
test("usuwa awarie i błędne odpowiedzi przed ponowieniem", async () => {
	send
		.mockRejectedValueOnce(Error("private"))
		.mockResolvedValueOnce(Response.json({ data: [{ embedding: [0] }] }));
	await expect(Promise.all([embed("D"), embed("D")])).rejects.toThrow(
		"MODEL_UNAVAILABLE",
	);
	await expect(embed("D")).rejects.toThrow("MODEL_INVALID_RESPONSE");
	expect((await embed("D"))[0]).toBe(1);
	expect(send).toHaveBeenCalledTimes(3);
});
test("po 512 wpisach usuwa najdawniej używany wektor", async () => {
	for (let i = 0; i < 512; i++) await embed(`limit-${i}`);
	await embed("limit-0");
	await embed("limit-512");
	await embed("limit-0");
	expect(send).toHaveBeenCalledTimes(513);
	await embed("limit-1");
	expect(send).toHaveBeenCalledTimes(514);
});
test("wektor o zerowej normie nie blokuje poprawnego ponowienia", async () => {
	send.mockResolvedValueOnce(vector(0));
	await expect(embed("invalid-zero")).rejects.toThrow("MODEL_INVALID_RESPONSE");
	expect((await embed("invalid-zero"))[0]).toBe(1);
	expect(send).toHaveBeenCalledTimes(2);
});
