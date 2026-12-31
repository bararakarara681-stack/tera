import { sql } from "../../shared/db";
import { taskQueue } from "../../shared/queue";

export async function dispatchDue(now: Date): Promise<number> {
	const tasks = await sql<{ id: string }[]>`
select t.id from tasks t join leads l on l.id=t.lead_id
where l.status='QUEUED' and t.status='QUEUED' and t.created_at<=${now.toISOString()}::timestamptz
and exists(select 1 from brand_settings where id=1 and not global_kill_switch)
and not exists(select 1 from task_dry_runs r where r.task_id=t.id)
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
