import { schedule } from "./reservations";
import { taskQueue } from "../../shared/queue";

export async function dispatchDue(now: Date): Promise<number> {
	const tasks = await schedule(now);
	if (!tasks.length) return 0;
	const queue = taskQueue();
	try {
		await queue.addBulk(
			tasks.map(({ id }) => ({
				name: "simulate",
				data: { taskId: id },
				opts: { jobId: id },
			})),
		);
		return tasks.length;
	} finally {
		await queue.close();
	}
}
