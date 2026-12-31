import { Queue } from "bullmq";
export const queueName =
	process.env.NODE_ENV === "test" ? "test-dry-run" : "studio-dry-run";
export function connection() {
	const url = process.env.REDIS_URL;
	if (!url) throw new Error("REDIS_URL");
	return { url };
}
export function taskQueue() {
	return new Queue<{ taskId: string }>(queueName, {
		connection: connection(),
		defaultJobOptions: { removeOnComplete: true, removeOnFail: true },
	});
}
