import { AsyncLocalStorage } from "node:async_hooks";
import { z } from "zod";

const price = z.number().nonnegative().max(1_000_000);
const rates = z.record(
	z.string().min(1),
	z.strictObject({ input: price, output: price }),
);
export function modelRates(raw: string | undefined) {
	if (!raw?.trim()) return {};
	try {
		return rates.parse(JSON.parse(raw));
	} catch {
		throw Error("Invalid configuration: AI_RATES_USD_PER_MILLION");
	}
}

export type ModelUsage = {
	calls: number;
	reused: number;
	input: number;
	output: number;
	unpriced: number;
	microUsd: number;
};
const current = new AsyncLocalStorage<{
	usage: ModelUsage;
	prices: z.infer<typeof rates>;
}>();

export async function measureModels<T>(
	run: () => Promise<T>,
	save: (usage: ModelUsage) => void,
) {
	const usage = {
		calls: 0,
		reused: 0,
		input: 0,
		output: 0,
		unpriced: 0,
		microUsd: 0,
	};
	const prices = modelRates(process.env.AI_RATES_USD_PER_MILLION);
	try {
		return await current.run({ usage, prices }, run);
	} finally {
		save(usage);
	}
}

const tokenCount = z.int().min(0).max(2147483647);
const tokens = z.object({
	prompt_tokens: tokenCount,
	completion_tokens: tokenCount.optional(),
});
export function countRequest(model: string, embedding: boolean) {
	const context = current.getStore();
	if (!context) return;
	const { usage, prices } = context;
	usage.calls++;
	usage.unpriced++;
	return (raw: unknown) => {
		const data = tokens.safeParse(raw);
		if (!data.success) return;
		const input = data.data.prompt_tokens;
		const output = embedding ? 0 : data.data.completion_tokens;
		if (output === undefined) return;
		usage.input += input;
		usage.output += output;
		if (!Object.hasOwn(prices, model)) return;
		const rate = prices[model];
		usage.microUsd += input * rate.input + output * rate.output;
		usage.unpriced--;
	};
}

export function recordReuse() {
	const context = current.getStore();
	if (context) context.usage.reused++;
}
