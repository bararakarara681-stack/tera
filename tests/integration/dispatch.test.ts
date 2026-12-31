import { schedule } from "../../worker/scheduler/reservations";
const now = new Date("2099-01-05T11:00Z");
async function executeTask(id: string, adapter: Parameters<typeof execute>[1]) {
	await schedule(now);
	return execute(id, adapter, () => now);
}
import { simulation } from "../../worker/tasks/business";
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { sql } from "../../shared/db";
import { dispatchDue } from "../../worker/scheduler/dispatch";
import { executeTask as execute } from "../../worker/tasks/execute";
import { taskQueue } from "../../shared/queue";

test("recovery, stop after delivery, lost lock and duplicate delivery", async () => {
	const [{ id: lead }] =
		await sql`insert into leads(canonical_post_url,payload,status) values(${randomUUID()},'{}','QUEUED') returning id`;
	await sql`with pre as (insert into tasks(lead_id,task_type,status) values(${lead},'BIZ_READ_POST','QUEUED') returning id) insert into task_dry_runs(task_id,status,verification_json) select id,'DONE','{"confirmed":true}' from pre`;
	const [{ id }] =
		await sql`insert into tasks(lead_id,task_type,status) values(${lead},'BIZ_COMMENT','QUEUED') returning id`;
	const queue = taskQueue();
	let externalWrites = 0;
	const adapter = {
		...simulation,
		perform: async (task: Parameters<typeof simulation.perform>[0]) => {
			externalWrites++;
			return simulation.perform(task);
		},
	};
	const [{ global_kill_switch: previous }] =
		await sql`select global_kill_switch from brand_settings`;
	try {
		expect(previous).toBe(false);
		await dispatchDue(now);
		await dispatchDue(now);
		expect((await queue.getJob(id))?.data).toEqual({ taskId: id });
		await sql`update brand_settings set global_kill_switch=true`;
		expect(await executeTask(id, adapter)).toBe("STOPPED");
		expect(externalWrites).toBe(0);
		await sql`update brand_settings set global_kill_switch=false`;
		expect(
			await executeTask(id, {
				...adapter,
				inspect: async (task: Parameters<typeof simulation.inspect>[0]) => {
					await (await queue.client).del("test:lock:account:business");
					return simulation.inspect(task);
				},
			}),
		).toBe("LOCK_LOST");
		expect(externalWrites).toBe(0);
		expect(
			await execute(id, adapter, () => new Date(now.getTime() + 2300)),
		).toBe("DONE");
		expect(
			await sql`select lateness_ms::int from task_dry_runs where task_id=${id}`,
		).toMatchObject([{ lateness_ms: 2300 }]);
		expect(await executeTask(id, adapter)).toBe("IGNORED");
		expect(externalWrites).toBe(1);
		expect(await sql`select status from tasks where id=${id}`).toMatchObject([
			{ status: "QUEUED" },
		]);
		const [{ id: second }] =
			await sql`insert into tasks(lead_id,task_type,status) values(${lead},'BIZ_DM','QUEUED') returning id`;
		const uncertain = {
			...adapter,
			perform: async () => {
				externalWrites++;
				throw new Error("lost acknowledgement");
			},
		};
		expect(await executeTask(second, uncertain)).toBe("NEEDS_HUMAN");
		expect(await executeTask(second, uncertain)).toBe("IGNORED");
		expect(externalWrites).toBe(2);
		expect(
			await sql`select event_code from audit_logs where lead_id=${lead} order by id`,
		).toMatchObject(
			[
				"DRY_RUN_STARTED",
				"DRY_RUN_DONE",
				"DRY_RUN_STARTED",
				"DRY_RUN_NEEDS_HUMAN",
			].map((event_code) => ({ event_code })),
		);
	} finally {
		await sql`update brand_settings set global_kill_switch=${previous}`;
		await sql`delete from audit_logs where lead_id=${lead}`;
		await sql`delete from leads where id=${lead}`;
		await queue.remove(id);
		await queue.close();
	}
});
