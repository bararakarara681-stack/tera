import { monitor, setAlarm } from "../ops/alerts";
import { Worker } from "bullmq";
import { connection, queueName } from "../../shared/queue";
import { executeTask, type ActionAdapter } from "../tasks/execute";
import { dispatchDue } from "./dispatch";

const simulation: ActionAdapter = { async inspect() {}, async perform() {} };

export function startDryRun() {
	const worker = new Worker<{ taskId: string }>(
		queueName,
		(job) => executeTask(job.data.taskId, simulation),
		{ connection: connection(), concurrency: 1 },
	);
	const alarm = (active: boolean) =>
		void setAlarm("DRY_RUN_QUEUE", active).catch(() =>
			console.error("ALARM_STORE_FAILED"),
		);
	worker.on("error", () => alarm(true));
	worker.on("failed", () => alarm(true));
	worker.on("completed", () => alarm(false));
	async function poll() {
		await monitor("DISPATCH", () => dispatchDue(new Date()));
		setTimeout(poll, 15000);
	}
	void poll();
}
