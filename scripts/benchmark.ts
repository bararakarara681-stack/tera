import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import postgres from "postgres";
import { strict as assert } from "node:assert";
import cases from "../docs/przyklady/discord.json" with { type: "json" };
import {
	buildClientSafeContext,
	forbidden,
	validateAndResolve,
} from "../shared/security/financial-firewall";
import { parseAlert } from "../worker/discord/parser";
import { generateDraft } from "../worker/ai/generator";
import { extractScope } from "../worker/ai/scope-extractor";

const now = new Date("2026-01-12T09:18:00Z");
function distribution(samples: number[]) {
	samples.sort((a, b) => a - b);
	const quantile = (q: number) =>
		Number(samples[Math.ceil(samples.length * q) - 1].toFixed(3));
	return { count: samples.length, p50: quantile(0.5), p95: quantile(0.95) };
}
async function seedPortfolio(sql: typeof import("../shared/db").sql) {
	await sql`with projects as (
insert into studio_projects(id,name,category,approved_for_sharing)
select md5(i::text)::uuid,'Projekt',case when i%2=0 then 'szafa' else 'hol' end,true from generate_series(1,1000) i returning id)
insert into project_photos(id,project_id,file_path,sha256,detected_features,indexed_at)
select id,id,'fixture.jpg',encode(digest(id::text,'sha256'),'hex'),array['zaoblenia'],${now.toISOString()}::timestamptz from projects`;
}
async function runSuite(sql: typeof import("../shared/db").sql) {
	const { receive } = await import("../worker/discord/client");
	const { matchPhotos } = await import("../worker/ai/photo-matcher");
	const messages = Array.from({ length: 100 }, (_, i) => ({
		...cases[0].message,
		id: String(1000 + i),
		content: `https://facebook.com/groups/${1000 + i}/posts/202/`,
	}));
	for (let run = 1; run <= 3; run++) {
		const intake: number[] = [],
			replay: number[] = [],
			prepare: number[] = [];
		for (const samples of [intake, replay]) {
			for (const msg of messages) {
				const start = performance.now();
				const result = await receive(msg, "100", now);
				samples.push(performance.now() - start);
				assert.equal(result.kind, samples === intake ? "created" : "duplicate");
			}
		}
		const [counts] =
			await sql`select count(*)::int as leads,(select count(*)::int from audit_logs where event_code='LEAD_CLASSIFIED') as classified from leads`;
		assert.equal(counts.leads, 100);
		assert.equal(counts.classified, 100);
		for (const msg of messages) {
			const parsed = parseAlert(msg);
			assert(parsed.kind === "lead");
			const lead = parsed.value;
			const start = performance.now();
			const context = buildClientSafeContext(lead);
			assert(!forbidden(JSON.stringify(context), lead));
			const scope = await extractScope(context);
			const matches = await matchPhotos(scope, lead.fbGroupId, 2);
			assert.equal(new Set(matches.map((m) => m.projectId)).size, 2);
			const draft = await generateDraft({ context, type: "BIZ_DM" });
			const settings = {
				portfolio_url: "https://example.test",
				phone_number: "000 000 000",
				studio_display_name: "Studio",
			};
			assert(validateAndResolve(draft, lead, settings).ok);
			prepare.push(performance.now() - start);
			assert(
				!validateAndResolve(
					{ ...draft, text: draft.text + " Koszt produkcji 1234 zł." },
					lead,
					settings,
				).ok,
			);
		}
		console.log(
			JSON.stringify({
				run,
				...counts,
				intakeMs: distribution(intake),
				replayMs: distribution(replay),
				prepareMs: distribution(prepare),
				blockedProbes: prepare.length,
			}),
		);
		if (run < 3) {
			await sql`delete from audit_logs`;
			await sql`delete from leads`;
		}
	}
}
async function benchmark() {
	assert(process.env.DATABASE_URL);
	const url = new URL(process.env.DATABASE_URL);
	assert(!url.searchParams.has("database") && !url.searchParams.has("dbname"));
	const admin = postgres(url.href, { max: 1 });
	const name = "bench_" + randomUUID().replaceAll("-", "");
	try {
		await admin`create database ${admin(name)}`;
		try {
			url.pathname = "/" + name;
			process.env.DATABASE_URL = url.href;
			process.env.LLM_API_KEY = "";
			execFileSync(
				process.execPath,
				["--import", "tsx", "scripts/migrate.ts"],
				{ stdio: "ignore" },
			);
			const { sql } = await import("../shared/db");
			try {
				assert.equal((await sql`select current_database() as db`)[0].db, name);
				await seedPortfolio(sql);
				if (process.argv.includes("--sql")) {
					const { comparePlans } = await import("./sql-plans");
					await comparePlans(distribution);
				} else {
					await runSuite(sql);
				}
			} finally {
				await sql.end();
			}
		} finally {
			await admin`drop database ${admin(name)}`;
		}
	} finally {
		await admin.end();
	}
}
benchmark().catch((error) => {
	console.error(
		"Benchmark failed",
		error.code ?? error.name,
		error.stack
			?.split("\n")
			.find((line: string) => line.includes("benchmark.ts:")),
	);
	process.exitCode = 1;
});
