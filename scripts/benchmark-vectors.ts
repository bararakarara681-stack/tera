import { execFileSync } from "node:child_process";
import { strict as assert } from "node:assert";
import { embed } from "../shared/ai";
import { measureModels } from "../shared/model-usage";

// This process uses no .env file or external services.
process.env.LLM_API_KEY = "fixture";
process.env.EMBEDDING_MODEL = "fixture-vector";
process.env.AI_RATES_USD_PER_MILLION =
	'{"fixture-vector":{"input":1,"output":0}}';
const size = 600;
const distinct = 60;
let requests = 0;
globalThis.fetch = async (_url, options) => {
	const { input } = JSON.parse(String(options?.body));
	requests++;
	await new Promise<void>((resolve) => setImmediate(resolve));
	return Response.json({
		usage: { prompt_tokens: 10 },
		data: [{ embedding: Array(1536).fill(Number(input)) }],
	});
};

async function run(parallel: number, cache: boolean) {
	process.env.EMBEDDING_CACHE_TTL_SECONDS = cache ? "900" : "0";
	process.env.EMBEDDING_CACHE_VERSION = `bench-${parallel}`;
	requests = 0;
	const start = performance.now();
	let peak = process.memoryUsage().heapUsed;
	await measureModels(
		async () => {
			for (let i = 0; i < size; i += parallel) {
				const ids = Array.from(
					{ length: parallel },
					(_, k) => Math.floor((i + k) / 10) + 1,
				);
				const vectors = await Promise.all(ids.map((n) => embed(String(n))));
				for (const [k, v] of vectors.entries()) {
					assert.equal(v.length, 1536);
					assert(v.every((x) => x === ids[k]));
				}
				peak = Math.max(peak, process.memoryUsage().heapUsed);
			}
		},
		(usage) => {
			assert.equal(requests, cache ? distinct : size);
			assert.equal(usage.calls, requests);
			assert.equal(usage.reused, size - requests);
			assert.equal(usage.unpriced, 0);
			assert.equal(usage.input, requests * 10);
			console.log(
				JSON.stringify({
					parallel,
					cache,
					requests,
					reused: usage.reused,
					syntheticTokens: usage.input,
					elapsedMs: Math.round(performance.now() - start),
					sampledHeapMiB: Math.round(peak / 1048576),
				}),
			);
		},
	);
}
const levels = [1, 6, 24];
if (process.argv[2] === "--sample") {
	const parallel = Number(process.argv[3]);
	assert(levels.includes(parallel));
	await run(parallel, process.argv[4] === "enabled");
} else {
	for (const parallel of levels) {
		for (const mode of ["disabled", "enabled"]) {
			execFileSync(
				process.execPath,
				[
					"--import",
					"tsx",
					import.meta.filename,
					"--sample",
					String(parallel),
					mode,
				],
				{ stdio: "inherit" },
			);
		}
	}
}
