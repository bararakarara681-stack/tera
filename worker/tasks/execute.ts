import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import { connection } from "../../shared/queue";
import { sql } from "../../shared/db";

import type { ActionAdapter, Task } from "./action-adapter";
import { decide } from "./business";
export type TaskResult =
	"SKIPPED" | "STOPPED" | "IGNORED" | "LOCK_LOST" | "DONE" | "NEEDS_HUMAN";
const key =
	process.env.NODE_ENV === "test"
		? "test:lock:account:business"
		: "lock:account:business";
const renew =
	"if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('pexpire',KEYS[1],30000) end return 0";
const release =
	"if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('del',KEYS[1]) end return 0";

export async function executeTask(
	taskId: string,
	adapter: ActionAdapter,
): Promise<TaskResult> {
	const [task] = await sql<
		Task[]
	>`select id,lead_id,task_type from ready_simulations where id=${taskId}`;
	if (!task) return "IGNORED";
	const redis = new Redis(connection().url, {
		maxRetriesPerRequest: 1,
		commandTimeout: 3000,
	});
	const token = randomUUID();
	let lost = false;
	let timer: NodeJS.Timeout | undefined;
	const owns = async () =>
		!lost && (await redis.eval(renew, 1, key, token)) === 1;
	try {
		if (!(await redis.set(key, token, "PX", 30000, "NX"))) return "LOCK_LOST";
		timer = setInterval(() => {
			owns()
				.then((ok) => {
					if (!ok) lost = true;
				})
				.catch(() => {
					lost = true;
				});
		}, 10000);
		if (
			!(
				await sql`select id from brand_settings where id=1 and not global_kill_switch`
			).length
		)
			return "STOPPED";
		const decision = decide(task, await adapter.inspect(task));
		const claim = await sql.begin(async (tx) => {
			if (
				!(
					await tx`select id from brand_settings where id=1 and not global_kill_switch for share`
				).length
			)
				return "STOPPED";
			if (
				!(
					await tx`select t.id from tasks t join leads l on l.id=t.lead_id where t.id=${taskId} and exists(select 1 from ready_simulations where id=t.id) and t.status='QUEUED' and l.status='QUEUED' for share`
				).length
			)
				return "IGNORED";
			if (!(await owns())) return "LOCK_LOST";
			const rows =
				await tx`insert into task_dry_runs(task_id,status) values(${taskId},'STARTED') on conflict do nothing returning task_id`;
			if (!rows.length) return "IGNORED";
			await tx`insert into audit_logs(lead_id,event_code,metadata_json) values(${task.lead_id},'DRY_RUN_STARTED',jsonb_build_object('taskId',${taskId}::uuid))`;
			return "STARTED";
		});
		if (claim !== "STARTED") return claim;
		let result: "DONE" | "NEEDS_HUMAN" | "SKIPPED" = "NEEDS_HUMAN";
		let reason = "UNCERTAIN_EFFECT";
		try {
			if (
				(await owns()) &&
				(
					await sql`select id from brand_settings where id=1 and not global_kill_switch`
				).length
			) {
				if (decision.status !== "PERFORM") {
					result = decision.status;
					reason = decision.reason;
				} else {
					const after = await adapter.perform({
						...task,
						sender: decision.sender,
					});
					if ((await owns()) && after.effect === "confirmed") {
						result = "DONE";
						reason = "SIMULATED_EFFECT";
					}
				}
			}
		} catch {
			/* Unknown outcome must not trigger automatic replay. */
		}
		await sql.begin(async (tx) => {
			await tx`update task_dry_runs set status=${result},finished_at=now(),verification_json=${JSON.stringify({ simulated: true, confirmed: result === "DONE" && reason !== "NO_MESSAGE_BUTTON", reason, sender: decision.status === "PERFORM" ? decision.sender : null })}::jsonb where task_id=${taskId}`;
			await tx`insert into audit_logs(lead_id,level,event_code,metadata_json) values(${task.lead_id},${result === "NEEDS_HUMAN" ? "WARN" : "INFO"},${`DRY_RUN_${result}`},jsonb_build_object('taskId',${taskId}::uuid))`;
		});
		return result;
	} finally {
		clearInterval(timer);
		try {
			await redis.eval(release, 1, key, token);
		} finally {
			redis.disconnect();
		}
	}
}
