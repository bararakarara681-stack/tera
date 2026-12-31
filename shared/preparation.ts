import type { TransactionSql } from "postgres";
import { sql } from "./db";
import { measureModels, type ModelUsage } from "./model-usage";

export async function measurePreparation<T>(id: string, run: () => Promise<T>) {
	const start = performance.now();
	let success = false;
	let metrics: ModelUsage | undefined;
	try {
		const result = await measureModels(run, (usage) => {
			metrics = usage;
		});
		success = true;
		return result;
	} finally {
		// Metrics must not change an already committed result or mask a security error.
		if (metrics) {
			const { calls, reused, input, output, unpriced, microUsd } = metrics;
			const duration = Math.round(performance.now() - start);
			try {
				await sql`insert into offer_preparations(lead_id,success,duration_ms,calls,embedding_reuses,input_tokens,output_tokens,unpriced,micro_usd)
values(${id},${success},${duration},${calls},${reused},${input},${output},${unpriced},${microUsd})`;
			} catch {
				console.error("PREPARATION_METRICS_UNAVAILABLE");
			}
		}
	}
}

type Report = {
	attempts: number;
	failed: number;
	calls: number;
	reused: number;
	prepared: number;
	unpriced: number;
	perLead: number | null;
	p50: number | null;
	p95: number | null;
};
export async function preparationMetrics(
	db: TransactionSql | typeof sql = sql,
) {
	const [summary] = await db<Report[]>`
with sample as (
select * from offer_preparations where finished_at between statement_timestamp()-interval '168 hours' and statement_timestamp()
), totals as (
select count(*)::int as attempts,
(count(*) filter(where not success))::int as failed,
coalesce(sum(embedding_reuses),0)::float8 as reused,
coalesce(sum(calls),0)::float8 as calls,
(count(distinct lead_id) filter(where success and calls>0))::int as prepared,
coalesce(sum(unpriced),0)::float8 as unpriced,
sum(micro_usd) as cost,
(percentile_disc(0.5) within group(order by duration_ms))::float8 as p50,
(percentile_disc(0.95) within group(order by duration_ms))::float8 as p95
from sample)
select attempts,failed,calls,reused,prepared,unpriced,p50,p95,
case when unpriced=0 then (cost/1000000/nullif(prepared,0))::float8 end as "perLead"
from totals`;
	return summary;
}
