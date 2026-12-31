import type { TransactionSql } from "postgres";
import { sql } from "../../shared/db";
import { disclosure } from "../../shared/security/financial-firewall";
import { plan, type Slot, type Account } from "./planner";

type Candidate = {
	id: string;
	lead_id: string;
	task_type: string;
	fb_group_id: string | null;
	account_code: string | null;
	scheduled_for: string | null;
};
async function history(tx: TransactionSql) {
	const rows = await tx<
		(Omit<Slot, "at"> & { at: string })[]
	>`select t.account_code as code,t.scheduled_for as at,t.task_type,t.lead_id,l.fb_group_id
from tasks t join leads l on l.id=t.lead_id join task_dry_runs r on r.task_id=t.id
where t.scheduled_for is not null and r.status<>'SKIPPED' and t.task_type<>'BIZ_READ_POST'
and coalesce(r.verification_json->>'reason','') not in ('NO_MESSAGE_BUTTON','ALREADY_CONFIRMED','SESSION_CHALLENGE','BLOCKED_BY_PIN')`;
	return rows.map((r) => ({ ...r, at: new Date(r.at) }));
}
function candidates(tx: TransactionSql) {
	return tx`select t.id,t.lead_id,t.task_type,l.fb_group_id,t.account_code,t.scheduled_for
from ready_simulations v join tasks t on t.id=v.id join leads l on l.id=v.lead_id
where (t.task_type<>'CHILD_COMMENT_WITH_PHOTO' or (
starts_with(t.generated_text,${disclosure + "."}) and exists(select 1 from project_photos p join studio_projects s on s.id=p.project_id where p.id=t.selected_photo_id and s.approved_for_sharing)))`;
}
export async function schedule(now: Date) {
	return sql.begin(async (tx) => {
		await tx`select pg_advisory_xact_lock(88234232)`;
		if (
			!(
				await tx`select id from brand_settings where id=1 and not global_kill_switch`
			).length
		)
			return [];
		const accounts = await tx<
			Account[]
		>`select * from accounts order by code for share`;
		const reservations = await history(tx);
		const rows = await tx<
			Candidate[]
		>`${candidates(tx)} and t.created_at<=${now.toISOString()}::timestamptz order by t.created_at,t.id for update of t`;
		const due: { id: string }[] = [];
		for (const row of rows) {
			const selected = row.account_code
				? accounts.filter((a) => a.code === row.account_code)
				: accounts;
			const slot = plan({ ...row, reservations }, selected, now);
			if (!slot) {
				if (row.scheduled_for)
					await tx`update tasks set scheduled_for=null where id=${row.id}`;
				continue;
			}
			const prior = row.scheduled_for ? new Date(row.scheduled_for) : null;
			const at = slot.at <= now && prior && prior <= now ? prior : slot.at;
			if (row.account_code !== slot.code || prior?.getTime() !== at.getTime())
				await tx`update tasks set account_code=${slot.code},scheduled_for=${at.toISOString()}::timestamptz where id=${row.id}`;
			reservations.push({ ...row, ...slot });
			if (slot.at <= now && due.length < 100) due.push({ id: row.id });
		}
		return due;
	});
}

export async function claimSlot(
	tx: TransactionSql,
	id: string,
	code: string,
	now: Date,
) {
	const [account] = await tx<
		Account[]
	>`select * from accounts where code=${code} for update`;
	if (!account) return null;
	const [row] = await tx<
		Candidate[]
	>`${candidates(tx)} and t.id=${id} and t.account_code=${code} and t.scheduled_for<=${now.toISOString()}::timestamptz for update of t`;
	if (!row?.scheduled_for) return null;
	const slot = plan(
		{ ...row, reservations: await history(tx) },
		[account],
		now,
	);
	if (!slot || slot.at > now) return null;
	await tx`update tasks set scheduled_for=${now.toISOString()}::timestamptz where id=${id}`;
	return { latenessMs: now.getTime() - new Date(row.scheduled_for).getTime() };
}
