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
