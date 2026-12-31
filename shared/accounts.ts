import { sql } from "./db";
import type { Account } from "../worker/scheduler/planner";
export type Profile = Account & {
	revision: number;
	pending: number;
	next_at: string | null;
	comments: number;
	messages: number;
};
export function profiles() {
	return sql<
		Profile[]
	>`select a.*,count(*) filter(where r.task_id is null and not exists(select 1 from task_dry_runs d where d.task_id=t.id) and t.status='QUEUED')::int as pending,
min(t.scheduled_for) filter(where r.task_id is null and not exists(select 1 from task_dry_runs d where d.task_id=t.id) and t.status='QUEUED') as next_at,
count(*) filter(where t.task_type in ('BIZ_COMMENT','CHILD_COMMENT_WITH_PHOTO') and r.status<>'SKIPPED' and (t.scheduled_for at time zone 'Europe/Warsaw')::date=(now() at time zone 'Europe/Warsaw')::date)::int as comments,
count(*) filter(where t.task_type='BIZ_DM' and r.status<>'SKIPPED' and (t.scheduled_for at time zone 'Europe/Warsaw')::date=(now() at time zone 'Europe/Warsaw')::date)::int as messages
from accounts a left join tasks t on t.account_code=a.code left join task_dry_runs r on r.task_id=t.id and coalesce(r.verification_json->>'reason','') not in ('NO_MESSAGE_BUTTON','ALREADY_CONFIRMED','SESSION_CHALLENGE','BLOCKED_BY_PIN')
group by a.code order by a.code`;
}
