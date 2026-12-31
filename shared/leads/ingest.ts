import type { DiscordLeadPayload } from "../types/discord-lead";
import { sql } from "../db";
import { qualify, type Settings } from "./qualify";
import type { TransactionSql } from "postgres";
export type LeadInput = Omit<
	DiscordLeadPayload,
	"discordMessageId" | "discordChannelId"
> & { discordMessageId: string | null; discordChannelId: string | null };

async function classify(
	tx: TransactionSql,
	id: string,
	input: LeadInput,
	now: Date,
	userId: string | null,
) {
	const [settings] = await tx<
		Settings[]
	>`select * from brand_settings where id=1`;
	const [similar] =
		await tx`select id from leads where fb_group_id=${input.fbGroupId}
 and status <> 'NEW' and id<>${id} and location=${input.location} and post_published_at between ${new Date(+now - 86400000).toISOString()} and ${now.toISOString()}
 and similarity(job_summary,${input.jobSummary})>=0.70::real order by post_published_at desc limit 1`;
	const { status, reasons } = qualify(
		{ ...input, duplicateWarning: input.duplicateWarning || !!similar },
		settings,
		now,
	);
	await tx`update leads set status=${status}, decision_reason=${reasons[0] ?? null}, possible_duplicate_of_lead_id=${similar?.id ?? null},updated_at=now() where id=${id}`;
	await tx`insert into audit_logs(lead_id,user_id,event_code,metadata_json) values(${id},${userId},'LEAD_CLASSIFIED',${JSON.stringify({ reasons })}::jsonb)`;
}

export async function ingest(
	input: LeadInput,
	now = new Date(),
	userId: string | null = null,
) {
	return sql.begin(async (tx) => {
		// Serialize related posts so simultaneous deliveries can see earlier matches.
		await tx`select pg_advisory_xact_lock(hashtext(${input.fbGroupId}))`;
		const [row] =
			await tx`insert into leads(canonical_post_url,discord_message_id,fb_group_id,location,job_summary,post_published_at,payload)
 values(${input.canonicalPostUrl},${input.discordMessageId},${input.fbGroupId},${input.location},${input.jobSummary},${input.postPublishedAt},${JSON.stringify(input)}::jsonb)
 on conflict do nothing returning id`;
		if (!row) return { kind: "duplicate" as const };
		await classify(tx, row.id, input, now, userId);
		return { kind: "created" as const, id: row.id as string };
	});
}
export async function recoverNew(
	now = new Date(),
	onlyId: string | null = null,
) {
	return sql.begin(async (tx) => {
		const rows =
			await tx`select id,payload from leads where status='NEW' and (${onlyId}::uuid is null or id=${onlyId}) order by created_at limit 100 for update skip locked`;
		for (const row of rows) await classify(tx, row.id, row.payload, now, null);
		return rows.length;
	});
}
