import { measureModels } from "../shared/model-usage";
import { assertDistinct } from "../worker/ai/generator";
import { afterEach, test, expect, vi } from "vitest";
import { embed, jsonModel, offlineMode } from "../shared/ai";
afterEach(() => {
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
});
test("unconfigured integration cannot send data", async () => {
	vi.stubEnv("LLM_API_KEY", "");
	const send = vi.fn();
	vi.stubGlobal("fetch", send);
	expect(offlineMode()).toBe(true);
	await expect(jsonModel("test", {})).rejects.toThrow();
	expect(send).not.toHaveBeenCalled();
});
test("separates instructions, JSON and images, enforces vector dimension and redacts provider errors", async () => {
	vi.stubEnv("LLM_API_KEY", "fake");
	const send = vi
		.fn()
		.mockResolvedValueOnce(
			Response.json({ choices: [{ message: { content: '{"ok":true}' } }] }),
		)
		.mockResolvedValueOnce(Response.json({ data: [{ embedding: [1] }] }))
		.mockResolvedValueOnce(new Response("private response", { status: 429 }));
	vi.stubGlobal("fetch", send);
	expect(
		await jsonModel("describe", { input: "data" }, [
			Buffer.from([255, 216, 255]),
		]),
	).toEqual({ ok: true });
	const body = JSON.parse(send.mock.calls[0][1].body);
	expect(body.messages[0].role).toBe("system");
	expect(body.messages[1].content[1].image_url.url).toMatch(
		/^data:image\/jpeg/,
	);
	await expect(embed("input")).rejects.toThrow("MODEL_INVALID_RESPONSE");
	await expect(embed("input")).rejects.toThrow(/^MODEL_UNAVAILABLE$/);
});

test("izoluje koszty równoległych przygotowań i ignoruje treść modelu", async () => {
	vi.stubEnv("LLM_API_KEY", "fake");
	vi.stubEnv("LLM_TEXT_MODEL", "chat");
	vi.stubEnv("EMBEDDING_MODEL", "vector");
	vi.stubEnv(
		"AI_RATES_USD_PER_MILLION",
		'{"chat":{"input":2,"output":6},"vector":{"input":0.2,"output":0}}',
	);
	vi.stubGlobal(
		"fetch",
		vi
			.fn()
			.mockResolvedValueOnce(
				Response.json({
					usage: { prompt_tokens: 100, completion_tokens: 10 },
					choices: [{ message: { content: '{"ok":true}' } }],
				}),
			)
			.mockResolvedValueOnce(
				Response.json({
					usage: { prompt_tokens: 50 },
					data: [{ embedding: Array(1536).fill(1) }],
				}),
			),
	);
	const stats: unknown[] = [];
	await Promise.all([
		measureModels(
			() => jsonModel("test", {}),
			(m) => stats.push(m),
		),
		measureModels(
			() => embed("private"),
			(m) => stats.push(m),
		),
	]);
	expect(stats).toEqual(
		expect.arrayContaining([
			{
				calls: 1,
				input: 100,
				output: 10,
				reused: 0,
				unpriced: 0,
				microUsd: 260,
			},
			{ calls: 1, input: 50, output: 0, reused: 0, unpriced: 0, microUsd: 10 },
		]),
	);
});
test("awaria i odpowiedź bez danych o tokenach nie dają pozornej zerowej ceny", async () => {
	vi.stubEnv("LLM_API_KEY", "fake");
	vi.stubGlobal(
		"fetch",
		vi
			.fn()
			.mockResolvedValueOnce(
				Response.json({ choices: [{ message: { content: "{}" } }] }),
			)
			.mockRejectedValueOnce(Error("private")),
	);
	const save = vi.fn();
	await expect(
		measureModels(async () => {
			await jsonModel("test", {});
			await embed("test");
		}, save),
	).rejects.toThrow("MODEL_UNAVAILABLE");
	expect(save).toHaveBeenCalledWith({
		calls: 2,
		input: 0,
		output: 0,
		reused: 0,
		unpriced: 2,
		microUsd: 0,
	});
});

test("przed zapisem rozlicza wolniejsze wektory nawet po awarii jednego żądania", async () => {
	vi.stubEnv("LLM_API_KEY", "fake");
	vi.stubEnv("EMBEDDING_MODEL", "vector");
	vi.stubEnv("AI_RATES_USD_PER_MILLION", '{"vector":{"input":1,"output":0}}');
	vi.stubGlobal(
		"fetch",
		vi
			.fn()
			.mockRejectedValueOnce(Error("private"))
			.mockImplementation(async () => {
				await new Promise((resolve) => setImmediate(resolve));
				return Response.json({
					usage: { prompt_tokens: 100 },
					data: [{ embedding: Array(1536).fill(1) }],
				});
			}),
	);
	const save = vi.fn();
	await expect(
		measureModels(
			() => assertDistinct("Zabudowa holu", ["Szafa", "Kuchnia", "Sypialnia"]),
			(usage) => save({ ...usage }),
		),
	).rejects.toThrow("MODEL_UNAVAILABLE");
	expect(save).toHaveBeenCalledWith({
		calls: 3,
		input: 200,
		output: 0,
		reused: 0,
		unpriced: 1,
		microUsd: 200,
	});
});
