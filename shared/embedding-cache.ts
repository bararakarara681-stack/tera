import { createHash } from "node:crypto";
import { recordReuse } from "./model-usage";

export function embeddingTTL(raw: string | undefined) {
	if (!raw?.trim()) return 900;
	if (!/^\d+$/.test(raw) || Number(raw) > 86400)
		throw Error("Invalid configuration: EMBEDDING_CACHE_TTL_SECONDS");
	return Number(raw);
}

type Entry = { value: Promise<number[]> | number[]; expires: number };
const capacity = 512;
const cache = new Map<string, Entry>();

export async function cachedEmbedding(
	input: { model: string; dimensions: number; input: string },
	fetchVector: () => Promise<number[]>,
) {
	const ttl = embeddingTTL(process.env.EMBEDDING_CACHE_TTL_SECONDS);
	if (!ttl) return fetchVector();
	const key = createHash("sha256")
		.update(
			JSON.stringify([
				input.model,
				process.env.EMBEDDING_CACHE_VERSION ?? "",
				input.dimensions,
				input.input,
			]),
		)
		.digest("hex");
	const found = cache.get(key);
	if (found) {
		cache.delete(key);
		if (found.expires > Date.now()) {
			cache.set(key, found);
			const vector = await found.value;
			recordReuse();
			return vector.slice();
		}
	}
	if (cache.size >= capacity) {
		const oldest = cache.keys().next().value;
		if (oldest !== undefined) cache.delete(oldest);
	}
	const pending = fetchVector();
	const entry: Entry = { value: pending, expires: Infinity };
	cache.set(key, entry);
	try {
		const vector = await pending;
		// Drop the promise so the cache doesn't retain the request's async context.
		entry.value = vector;
		entry.expires = Date.now() + 1000 * ttl;
		return vector.slice();
	} catch (error) {
		if (cache.get(key) === entry) cache.delete(key);
		throw error;
	}
}
