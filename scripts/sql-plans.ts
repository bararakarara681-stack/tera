import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { sql } from "../shared/db";
import { photoCandidatesQuery } from "../worker/ai/photo-matcher";

type Plan = {
	"Node Type": string;
	"Relation Name"?: string;
	"Index Name"?: string;
	"Actual Rows": number;
	"Shared Hit Blocks": number;
	"Shared Read Blocks": number;
	Plans?: Plan[];
};
type Explain = { "Execution Time": number; Plan: Plan };

function historyScan(plan: Plan): Plan | undefined {
	if (plan["Relation Name"] === "photo_group_usage") return plan;
	for (const child of plan.Plans ?? []) {
		const scan = historyScan(child);
		if (scan) return scan;
	}
}

export async function comparePlans(
	distribution: (samples: number[]) => {
		count: number;
		p50: number;
		p95: number;
	},
) {
	const migration = await readFile(
		"drizzle/0011_photo_usage_group_time.sql",
		"utf8",
	);
	const query = () => photoCandidatesQuery("1000", null);
	await sql.begin(async (tx) => {
		const [db] = await tx`select current_database() as name`;
		assert.match(db.name, /^bench_[a-f0-9]{32}$/);
		await tx`set local time zone 'UTC'`;
		await tx`drop index photo_usage_group_time`;
		// Ten 60-day windows, ten photos per group per window. now() is fixed in a transaction.
		await tx`insert into photo_group_usage(photo_id,fb_group_id,used_at)
select md5(i::text)::uuid,(1000+(i+n)%100)::text,
now() - (60*n+i%60)*interval '24 hours'
from generate_series(1,1000) i cross join generate_series(0,9) n`;
		await tx`analyze project_photos`;
		await tx`analyze studio_projects`;
		await tx`analyze photo_group_usage`;
		const explain = async () => {
			const [row] = await tx<
				{ "QUERY PLAN": Explain[] }[]
			>`explain (analyze, buffers, format json) ${query()}`;
			return row["QUERY PLAN"][0];
		};
		let baseline: string[] | undefined;
		for (const phase of ["before", "after"]) {
			if (phase === "after") await tx.unsafe(migration);
			const ids = (await tx<{ id: string }[]>`${query()}`).map((row) => row.id);
			assert.equal(ids.length, 990);
			baseline ??= ids;
			assert.deepEqual(ids, baseline);
			await explain();
			const samples: Explain[] = [];
			for (let i = 0; i < 100; i++) samples.push(await explain());
			const plan = samples[samples.length - 1].Plan;
			const scan = historyScan(plan);
			assert(scan);
			const [size] =
				await tx`select coalesce(pg_relation_size(to_regclass('photo_usage_group_time')),0)::integer as bytes`;
			console.log(
				JSON.stringify({
					phase,
					indexBytes: size.bytes,
					rows: plan["Actual Rows"],
					executionMs: distribution(samples.map((s) => s["Execution Time"])),
					sharedHit: plan["Shared Hit Blocks"],
					sharedRead: plan["Shared Read Blocks"],
					historyScan: scan["Node Type"],
					index: scan["Index Name"] ?? scan.Plans?.[0]?.["Index Name"],
					historyHit: scan["Shared Hit Blocks"],
					historyRead: scan["Shared Read Blocks"],
				}),
			);
		}
	});
}
