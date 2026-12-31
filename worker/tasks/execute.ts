import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import { connection } from "../../shared/queue";
import { sql } from "../../shared/db";

import type { ActionAdapter, Task } from "./action-adapter";
import { decide } from "./business";
export type TaskResult =
	"SKIPPED" | "STOPPED" | "IGNORED" | "LOCK_LOST" | "DONE" | "NEEDS_HUMAN";
import { claimSlot } from "../scheduler/reservations";
async function quarantine(code: string) {
	await sql.begin(async (tx) => {
		const rows =
			await tx`update accounts set status='NEEDS_HUMAN',revision=revision+1 where code=${code} and status='ACTIVE' returning code`;
		if (rows.length)
			await tx`insert into audit_logs(account_code,event_code,level) values(${code},'ACCOUNT_NEEDS_HUMAN','WARN')`;
	});
}
const renew =
	"if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('pexpire',KEYS[1],30000) end return 0";
const release =
	"if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('del',KEYS[1]) end return 0";

export async function executeTask(
	taskId: string,
	adapter: ActionAdapter,
	clock: () => Date = () => new Date(),
): Promise<TaskResult> {
	const [task] = await sql<
		(Task & { account_code: string })[]
	>`select v.id,v.lead_id,v.task_type,t.account_code from ready_simulations v join tasks t on t.id=v.id join accounts a on a.code=t.account_code where v.id=${taskId} and a.status='ACTIVE' and t.scheduled_for<=${clock().toISOString()}::timestamptz`;
	if (!task) return "IGNORED";
	const key = `${process.env.NODE_ENV === "test" ? "test:" : ""}lock:account:${task.account_code}`;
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
				await sql`select id from brand_settings where id=1 and not global_kill_switch and exists(select 1 from accounts where code=${task.account_code} and status='ACTIVE')`
			).length
		)
			return "STOPPED";
		let decision: ReturnType<typeof decide>;
		try {
			decision = decide(task, await adapter.inspect(task));
		} catch {
			await quarantine(task.account_code);
			return "NEEDS_HUMAN";
		}
		const claim = await sql.begin(async (tx) => {
			if (
				!(
					await tx`select id from brand_settings where id=1 and not global_kill_switch for share`
				).length
			)
				return "STOPPED";
			if (!(await owns())) return "LOCK_LOST";
			const slot = await claimSlot(tx, taskId, task.account_code, clock());
			if (!slot) return "STOPPED";
			const rows =
				await tx`insert into task_dry_runs(task_id,lateness_ms,started_at,status) values(${taskId},${slot.latenessMs},clock_timestamp(),'STARTED') on conflict do nothing returning task_id`;
			if (!rows.length) return "IGNORED";
			await tx`insert into audit_logs(account_code,lead_id,event_code,metadata_json) values(${task.account_code},${task.lead_id},'DRY_RUN_STARTED',jsonb_build_object('taskId',${taskId}::uuid))`;
			return "STARTED";
		});
		if (claim !== "STARTED") return claim;
		let result: "DONE" | "NEEDS_HUMAN" | "SKIPPED" = "NEEDS_HUMAN";
		let reason = "UNCERTAIN_EFFECT";
		try {
			if (
				(await owns()) &&
				(
					await sql`select id from brand_settings where id=1 and not global_kill_switch and exists(select 1 from accounts where code=${task.account_code} and status='ACTIVE')`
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
					if (after.session !== "active") reason = "SESSION_CHALLENGE";
					else if (
						decision.sender === "child" &&
						(!after.attachment?.thumbnail || !after.attachment.linkedMention)
					)
						reason = "MENTION_OR_UPLOAD_FAILED";
					else if ((await owns()) && after.effect === "confirmed") {
						result = "DONE";
						reason = "SIMULATED_EFFECT";
					}
				}
			}
		} catch {
			/* Unknown outcome must not trigger automatic replay. */
		}
		if (reason === "SESSION_CHALLENGE" || reason === "BLOCKED_BY_PIN")
			await quarantine(task.account_code);
		await sql.begin(async (tx) => {
			await tx`update task_dry_runs set status=${result},finished_at=clock_timestamp(),verification_json=${JSON.stringify({ simulated: true, confirmed: result === "DONE" && reason !== "NO_MESSAGE_BUTTON", reason, sender: decision.status === "PERFORM" ? decision.sender : null })}::jsonb where task_id=${taskId}`;
			await tx`insert into audit_logs(account_code,lead_id,level,event_code,metadata_json) values(${task.account_code},${task.lead_id},${result === "NEEDS_HUMAN" ? "WARN" : "INFO"},${`DRY_RUN_${result}`},jsonb_build_object('taskId',${taskId}::uuid))`;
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
