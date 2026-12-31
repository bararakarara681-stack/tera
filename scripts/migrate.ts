import { readFile, readdir } from "node:fs/promises";
import { sql } from "../shared/db";

async function migrate() {
	if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL");
	const files = (await readdir("drizzle"))
		.filter((f) => /^\d+_.*\.sql$/.test(f))
		.sort();
	await sql.begin(async (tx) => {
		await tx`select pg_advisory_xact_lock(88234231)`;
		await tx`create table if not exists schema_migrations(name text primary key, applied_at timestamptz not null default now())`;
		for (const file of files) {
			if (
				(await tx`select name from schema_migrations where name=${file}`).length
			)
				continue;
			await tx.unsafe(await readFile(`drizzle/${file}`, "utf8"));
			await tx`insert into schema_migrations(name) values (${file})`;
			console.log("Applied", file);
		}
	});
}
migrate()
	.catch((e) => {
		console.error("Migration failed", e.code ?? e.message);
		process.exitCode = 1;
	})
	.finally(() => sql.end());
