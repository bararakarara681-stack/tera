import { schedule } from "../../worker/scheduler/reservations";
const now = new Date("2099-01-05T11:00Z");
async function executeTask(id: string, adapter: Parameters<typeof execute>[1]) {
	await schedule(now);
	return execute(id, adapter, () => now);
}
import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { sql } from "../../shared/db";
import { executeTask as execute } from "../../worker/tasks/execute";
import { simulation } from "../../worker/tasks/business";

test("business sequence blocks premature delivery and never repeats uncertain writes", async () => {
	const [{ id: lead }] =
		await sql`insert into leads(canonical_post_url,payload,status) values(${randomUUID()},'{}','QUEUED') returning id`;
	try {
		const ids: Record<string, string> = {};
		for (const kind of ["BIZ_DM", "BIZ_COMMENT", "BIZ_READ_POST"]) {
			const [{ id }] =
				await sql`insert into tasks(lead_id,task_type,status) values(${lead},${kind},'QUEUED') returning id`;
			ids[kind] = id;
		}
		let writes = 0;
		const adapter = {
			...simulation,
			perform: async () => {
				writes++;
				throw new Error("lost acknowledgement");
			},
		};
		expect(await executeTask(ids.BIZ_DM, adapter)).toBe("IGNORED");
		expect(await executeTask(ids.BIZ_COMMENT, adapter)).toBe("IGNORED");
		expect(writes).toBe(0);
		expect(await executeTask(ids.BIZ_READ_POST, adapter)).toBe("DONE");
		expect(writes).toBe(0);
		expect(await executeTask(ids.BIZ_COMMENT, adapter)).toBe("NEEDS_HUMAN");
		expect(await executeTask(ids.BIZ_COMMENT, adapter)).toBe("IGNORED");
		expect(await executeTask(ids.BIZ_DM, adapter)).toBe("IGNORED");
		expect(writes).toBe(1);
	} finally {
		await sql`delete from audit_logs where lead_id=${lead}`;
		await sql`delete from leads where id=${lead}`;
	}
});
