import { test, expect } from "vitest";
import { sql } from "../../shared/db";
import cases from "../../docs/przyklady/discord.json";
import { receive } from "../../worker/discord/client";
import { recoverNew } from "../../shared/leads/ingest";

test("concurrent Discord variants produce one classified record and one audit event", async () => {
	const group = String(Date.now());
	const input = {
		...cases[0].message,
		id: group,
		content: "https://facebook.com/groups/" + group + "/posts/20/",
	};
	input.embeds = structuredClone(input.embeds);
	const summary = input.embeds[0].fields.find(
		(f) => f.name === "Podsumowanie zlecenia",
	);
	if (!summary) throw new Error("Missing summary fixture");
	summary.value = "abcdefg";
	const now = new Date("2026-01-12T09:18:00Z");
	try {
		expect((await receive(input, "200", now)).kind).toBe("ignored");
		const results = await Promise.all([
			receive(input, "100", now),
			receive(
				{
					...input,
					id: group + "1",
					content: input.content.replace("posts", "permalink"),
				},
				"100",
				now,
			),
		]);
		expect(results.map((r) => r.kind).sort()).toEqual(["created", "duplicate"]);
		const rows = await sql`select * from leads where fb_group_id=${group}`;
		expect(rows).toHaveLength(1);
		expect(rows[0].status).toBe("AWAITING_APPROVAL");
		expect(rows[0].decision_reason).toBe("POSSIBLE_GROUP_DUPLICATE");
		expect(
			await sql`select id from audit_logs where lead_id=${rows[0].id}`,
		).toHaveLength(1);
		summary.value = "abcdefgh";
		await receive(
			{
				...input,
				id: group + "2",
				content: input.content.replace("/20/", "/21/"),
			},
			"100",
			now,
		);
		const [second] =
			await sql`select * from leads where discord_message_id=${group + "2"}`;
		expect(second.possible_duplicate_of_lead_id).toBe(rows[0].id);
		await sql`update leads set status='NEW' where id=${second.id}`;
		await recoverNew(now, second.id);
		expect(
			(await sql`select status from leads where id=${second.id}`)[0].status,
		).toBe("AWAITING_APPROVAL");
	} finally {
		await sql`delete from audit_logs where lead_id in (select id from leads where fb_group_id=${group})`;
		await sql`delete from leads where fb_group_id=${group}`;
	}
});
