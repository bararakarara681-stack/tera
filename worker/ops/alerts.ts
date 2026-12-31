import { sql } from "../../shared/db";

type Alarm = "ARTIFACT_RETENTION" | "DISPATCH" | "DRY_RUN_QUEUE";

export async function setAlarm(code: Alarm, active: boolean) {
	await sql.begin(async (tx) => {
		const changed = active
			? await tx`insert into worker_alerts(code) values(${code}) on conflict do nothing returning code`
			: await tx`delete from worker_alerts where code=${code} returning code`;
		if (changed.length)
			await tx`insert into audit_logs(level,event_code) values(${active ? "ERROR" : "INFO"},${code + (active ? "_FAILED" : "_RECOVERED")})`;
	});
}

export async function monitor(code: Alarm, operation: () => Promise<unknown>) {
	let failed = false;
	try {
		await operation();
	} catch {
		failed = true;
		console.error(`${code}_FAILED`);
	}
	await setAlarm(code, failed).catch(() => console.error("ALARM_STORE_FAILED"));
}
