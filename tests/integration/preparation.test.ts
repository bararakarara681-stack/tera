import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { sql } from "../../shared/db";
import { regenerate } from "../../shared/leads/approval";
import { receive } from "../../worker/discord/client";
import cases from "../../docs/przyklady/discord.json";
import { preparationMetrics } from "../../shared/preparation";

test("nieudane wywołanie modelu i lokalne ponowienie pozostają oddzielnymi próbami", async () => {
	const group = String(Date.now()) + "82";
	const actor = {
		id: randomUUID(),
		email: randomUUID() + "@example.test",
		role: "ADMIN" as const,
	};
	await sql`insert into users(id,email,password_hash) values(${actor.id},${actor.email},'disabled')`;
	try {
		const result = await receive(
			{
				...cases[0].message,
				id: group,
				content: `https://facebook.com/groups/${group}/posts/2/`,
			},
			"100",
			new Date("2026-01-12T09:18:00Z"),
		);
		if (result.kind !== "created") throw Error("fixture");
		vi.stubEnv("LLM_API_KEY", "fake");
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(new Response("private", { status: 429 })),
		);
		await expect(regenerate(result.id, { revision: 0 }, actor)).rejects.toThrow(
			"MODEL_UNAVAILABLE",
		);
		vi.stubEnv("LLM_API_KEY", "");
		const offline = await regenerate(result.id, { revision: 0 }, actor);
		expect(
			await sql`select success,calls,unpriced from offer_preparations where lead_id=${result.id} order by success`,
		).toEqual([
			{ success: false, calls: 1, unpriced: 1 },
			{ success: true, calls: 0, unpriced: 0 },
		]);
		vi.stubEnv("LLM_API_KEY", "fake");
		vi.stubEnv("LLM_TEXT_MODEL", "chat");
		vi.stubEnv("EMBEDDING_MODEL", "vector");
		vi.stubEnv("STUDIO_PHONE", "000 000 000");
		vi.stubEnv("PORTFOLIO_URL", "https://example.test/realizacje");
		vi.stubEnv(
			"AI_RATES_USD_PER_MILLION",
			'{"chat":{"input":2,"output":6},"vector":{"input":1,"output":0}}',
		);
		const chat = (message: unknown) =>
			Response.json({
				usage: { prompt_tokens: 100, completion_tokens: 10 },
				choices: [{ message: { content: JSON.stringify(message) } }],
			});
		vi.stubGlobal(
			"fetch",
			vi
				.fn()
				.mockResolvedValueOnce(
					chat({
						subScopes: ["szafa"],
						mandatoryConstraints: ["syntetyczne-testowe"],
						timelineHint: null,
						missingInfo: [],
					}),
				)
				.mockResolvedValueOnce(
					Response.json({
						usage: { prompt_tokens: 50 },
						data: [{ embedding: Array(1536).fill(1) }],
					}),
				)
				.mockResolvedValueOnce(
					chat({
						text: offline.tasks.find((t) => t.type === "BIZ_COMMENT")?.text,
					}),
				)
				.mockResolvedValueOnce(
					chat({ text: offline.tasks.find((t) => t.type === "BIZ_DM")?.text }),
				),
		);
		await regenerate(result.id, { revision: 1 }, actor);
		expect(
			await sql`select calls,unpriced,micro_usd::int as cost from offer_preparations where lead_id=${result.id} and success and calls>0`,
		).toEqual([{ calls: 4, unpriced: 0, cost: 830 }]);
	} finally {
		vi.unstubAllEnvs();
		vi.unstubAllGlobals();
		await sql`delete from audit_logs where lead_id in(select id from leads where fb_group_id=${group})`;
		await sql`delete from leads where fb_group_id=${group}`;
		await sql`delete from users where id=${actor.id}`;
	}
});
test("koszt na unikalny lead obejmuje ponowienia i wymaga kompletnych danych", async () => {
	await sql.begin(async (tx) => {
		await tx`create temporary table offer_preparations (like public.offer_preparations including defaults) on commit drop`;
		const lead = randomUUID();
		expect(await preparationMetrics(tx)).toMatchObject({
			attempts: 0,
			perLead: null,
		});
		await tx`insert into offer_preparations(lead_id,success,duration_ms,calls,input_tokens,output_tokens,unpriced,micro_usd) values
(${lead},true,10,2,10,10,0,100),
(${lead},true,20,1,20,10,0,100),
(${lead},false,30,1,0,10,0,50),
(gen_random_uuid(),true,5,0,0,0,0,0)`;
		expect(await preparationMetrics(tx)).toMatchObject({
			attempts: 4,
			failed: 1,
			calls: 4,
			prepared: 1,
			perLead: 0.00025,
			p95: 30,
		});
		await tx`update offer_preparations set unpriced=1 where not success`;
		expect(await preparationMetrics(tx)).toMatchObject({
			unpriced: 1,
			perLead: null,
		});
	});
});
