import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { sql } from "../../shared/db";
import { schedule } from "../../worker/scheduler/reservations";
import { executeTask } from "../../worker/tasks/execute";
import { simulation } from "../../worker/tasks/business";
import { disclosure } from "../../shared/security/financial-firewall";

test("isolates one of six profiles, rechecks permission and limits and records partial simulation", async () => {
	const now = new Date("2099-02-02T11:00Z");
	const before = await sql`select * from accounts where role='CHILD'`;
	expect(before).toHaveLength(5);
	const [{ id: lead }] =
		await sql`insert into leads(canonical_post_url,payload,status) values(${randomUUID()},'{}','QUEUED') returning id`;
	const [{ id: project }] =
		await sql`insert into studio_projects(name,category,approved_for_sharing) values('Test','Test',true) returning id`;
	const [{ last }] =
		await sql`select coalesce(max(id),0) as last from audit_logs`;
	try {
		await sql`with pre as (insert into tasks(lead_id,task_type,status) values(${lead},'BIZ_COMMENT','QUEUED') returning id) insert into task_dry_runs(task_id,status,verification_json) select id,'DONE','{"confirmed":true}' from pre`;
		for (let i = 0; i < 2; i++) {
			const [{ id }] =
				await sql`insert into project_photos(project_id,file_path,sha256) values(${project},'synthetic',${randomUUID()}) returning id`;
			await sql`insert into tasks(lead_id,task_type,status,selected_photo_id,generated_text) values(${lead},'CHILD_COMMENT_WITH_PHOTO','QUEUED',${id},${disclosure + "."})`;
		}
		await sql`update accounts set status='DISABLED',participating=false where role='CHILD'`;
		await schedule(now);
		expect(
			await sql`select id from tasks where lead_id=${lead} and account_code is not null`,
		).toHaveLength(0);
		await sql`update accounts set status='ACTIVE',participating=true,stage=0,comment_limit=1 where role='CHILD'`;
		await Promise.all([schedule(now), schedule(now)]);
		const rows =
			await sql`select id,account_code from tasks where lead_id=${lead} and account_code is not null order by account_code`;
		expect(rows.map((t) => t.account_code)).toEqual(["child_01", "child_02"]);
		const [a, b] = rows;
		await sql`update studio_projects set approved_for_sharing=false where id=${project}`;
		expect(await executeTask(b.id, simulation, () => now)).toBe("STOPPED");
		await sql`update studio_projects set approved_for_sharing=true where id=${project}`;
		await sql`update accounts set comment_limit=0 where code=${b.account_code}`;
		expect(await executeTask(b.id, simulation, () => now)).toBe("STOPPED");
		await sql`update accounts set comment_limit=1 where code=${b.account_code}`;
		expect(
			await executeTask(
				a.id,
				{
					...simulation,
					inspect: async (task) => ({
						...(await simulation.inspect(task)),
						session: "challenge",
					}),
				},
				() => now,
			),
		).toBe("NEEDS_HUMAN");
		expect(
			await sql`select code from accounts where status='ACTIVE'`,
		).toHaveLength(5);
		expect(await executeTask(b.id, simulation, () => now)).toBe("DONE");
		expect(await executeTask(b.id, simulation, () => now)).toBe("IGNORED");
		expect(
			await sql`select status from simulation_outcomes where lead_id=${lead}`,
		).toMatchObject([{ status: "PARTIAL_DONE" }]);
	} finally {
		await sql`delete from audit_logs where lead_id=${lead} or (id>${last} and account_code='child_01' and event_code='ACCOUNT_NEEDS_HUMAN')`;
		await sql`delete from leads where id=${lead}`;
		await sql`delete from studio_projects where id=${project}`;
		for (const row of before)
			await sql`update accounts set ${sql(row, "status", "participating", "stage", "revision", "comment_limit")} where code=${row.code}`;
	}
});
