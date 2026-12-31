import type { TransactionSql } from "postgres";
import { sql } from "../../shared/db";

type Summary = {
	total: number;
	manual: number;
	skipped: number;
	lateCount: number;
	late50: number | null;
	late95: number | null;
	run50: number | null;
	run95: number | null;
};

export async function simulationMetrics(db: TransactionSql | typeof sql = sql) {
	const [summary] = await db<Summary[]>`
with sample as (
select status,lateness_ms,extract(epoch from finished_at-started_at)*1000 as duration
from task_dry_runs
where finished_at between now()-interval '168 hours' and now()
and finished_at>=started_at and status in ('DONE','SKIPPED','NEEDS_HUMAN'))
select count(*)::int as total,
(count(*) filter(where status='NEEDS_HUMAN'))::int as manual,
(count(*) filter(where status='SKIPPED'))::int as skipped,
count(lateness_ms)::int as "lateCount",
(percentile_disc(0.5) within group(order by lateness_ms))::float8 as "late50",
(percentile_disc(0.95) within group(order by lateness_ms))::float8 as "late95",
(percentile_disc(0.5) within group(order by duration))::float8 as "run50",
(percentile_disc(0.95) within group(order by duration))::float8 as "run95"
from sample`;
	return summary;
}
