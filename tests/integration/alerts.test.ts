import { expect, test } from "vitest";
import { sql } from "../../shared/db";
import { setAlarm } from "../../worker/ops/alerts";

test("repeated failures and recovery create one audit event per transition", async () => {
	const code = "ARTIFACT_RETENTION";
	expect(
		await sql`select code from worker_alerts where code=${code}`,
	).toHaveLength(0);
	const [{ last }] =
		await sql`select coalesce(max(id),0) as last from audit_logs`;
	try {
		await Promise.all([setAlarm(code, true), setAlarm(code, true)]);
		expect(
			await sql`select code from worker_alerts where code=${code}`,
		).toHaveLength(1);
		await setAlarm(code, false);
		await setAlarm(code, false);
		expect(
			await sql`select code from worker_alerts where code=${code}`,
		).toHaveLength(0);
		expect(
			await sql`select event_code from audit_logs where id>${last} and event_code in ('ARTIFACT_RETENTION_FAILED','ARTIFACT_RETENTION_RECOVERED') order by id`,
		).toMatchObject([
			{ event_code: "ARTIFACT_RETENTION_FAILED" },
			{ event_code: "ARTIFACT_RETENTION_RECOVERED" },
		]);
	} finally {
		await setAlarm(code, false);
		await sql`delete from audit_logs where id>${last} and event_code in ('ARTIFACT_RETENTION_FAILED','ARTIFACT_RETENTION_RECOVERED')`;
	}
});
