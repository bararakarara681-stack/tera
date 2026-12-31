import { sql } from "../../shared/db";
import { taskQueue } from "../../shared/queue";

export async function dispatchDue(now: Date): Promise<number> {
	const tasks = await sql<{ id: string }[]>`
select t.id from ready_simulations t
where t.created_at<=${now.toISOString()}::timestamptz
and exists(select 1 from brand_settings where id=1 and not global_kill_switch)

order by t.created_at,t.id limit 100`;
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
