import { expect, test } from "vitest";
import { sql } from "../../shared/db";
import { simulationMetrics } from "../../worker/ops/metrics";

test("percentyle pomijają brak pomiaru, trwające i stare symulacje", async () => {
	await sql.begin(async (tx) => {
		await tx`create temporary table task_dry_runs(status text,started_at timestamptz,finished_at timestamptz,lateness_ms bigint) on commit drop`;
		expect(await simulationMetrics(tx)).toMatchObject({
			total: 0,
			run95: null,
			late50: null,
		});
		await tx`insert into task_dry_runs values
('DONE',now()-interval '10 ms',now(),0),
('SKIPPED',now()-interval '20 ms',now(),null),
('NEEDS_HUMAN',now()-interval '30 ms',now(),2300),
('STARTED',now(),null,4000),
('DONE',now()-interval '9 days',now()-interval '8 days',5000)`;
		expect(await simulationMetrics(tx)).toEqual({
			total: 3,
			manual: 1,
			skipped: 1,
			lateCount: 2,
			late50: 0,
			late95: 2300,
			run50: 20,
			run95: 30,
		});
	});
});
