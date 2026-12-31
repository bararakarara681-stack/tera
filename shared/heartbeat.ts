import { Redis } from "ioredis";
import { sql } from "./db";

const key =
	process.env.NODE_ENV === "test"
		? "test:worker:heartbeat"
		: "worker:heartbeat";
const ttl = 45;
let client: Redis | undefined;
function redis() {
	if (!process.env.REDIS_URL) throw new Error("REDIS_URL");
	if (!client || client.status === "end") {
		client = new Redis(process.env.REDIS_URL, {
			connectTimeout: 2000,
			commandTimeout: 3000,
			maxRetriesPerRequest: 1,
			retryStrategy: () => null,
		});
		client.on("error", () => console.error("Redis connection unavailable"));
	}
	return client;
}

export async function heartbeat(): Promise<void> {
	await redis().set(key, Date.now(), "EX", ttl);
}

export async function checkHealth(now = Date.now()) {
	const [database, beat] = await Promise.allSettled([
		sql`select 1`,
		redis().get(key),
	]);
	const age =
		beat.status === "fulfilled" && beat.value
			? now - Number(beat.value)
			: Infinity;
	return {
		database: database.status === "fulfilled",
		redis: beat.status === "fulfilled",
		worker: age < ttl * 1000 && age >= -5000,
	};
}
