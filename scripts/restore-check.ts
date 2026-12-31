import { execFileSync } from "node:child_process";
import { hash } from "bcryptjs";
import sharp from "sharp";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { NextRequest } from "next/server";

const [mode, database, directory] = process.argv.slice(2);
assert(/^drill_[a-f0-9]{24}$/.test(database));
assert(
	/^\/tmp\/studio-restore\.[a-zA-Z0-9]+\/(source|target)$/.test(directory),
);
const url = new URL(`postgres://127.0.0.1:55432/${database}`);
url.username = process.env.POSTGRES_USER ?? "";
url.password = process.env.POSTGRES_PASSWORD ?? "";
process.env.DATABASE_URL = url.href;
process.env.AUTH_SECRET = randomUUID();
process.env.AUTH_URL = "http://localhost:3000";
if (mode === "seed") {
	assert(directory.endsWith("/source"));
	execFileSync(process.execPath, ["--import", "tsx", "scripts/migrate.ts"], {
		stdio: "inherit",
	});
}
process.chdir(directory);
const { sql } = await import("../shared/db");
const { readPhoto, storePhoto } = await import("../worker/portfolio/storage");
const email = "restore@example.test";
const password = process.env.DRILL_PASSWORD;
assert(password);

async function seed(secret: string) {
	await sql`update brand_settings set global_kill_switch=true where id=1`;
	await sql`insert into users(email,password_hash) values(${email},${await hash(secret, 4)})`;
	const [project] =
		await sql`insert into studio_projects(name,category) values('Test','Test') returning id`;
	for (const background of ["red", "blue"]) {
		const bytes = await sharp({
			create: { width: 8, height: 8, channels: 3, background },
		})
			.png()
			.toBuffer();
		const file = new File([new Uint8Array(bytes)], "test.png", {
			type: "image/png",
		});
		assert.equal((await storePhoto(project.id, file)).kind, "created");
	}
	const [lead] =
		await sql`insert into leads(canonical_post_url,payload,status) values('https://example.test/restore','{}','QUEUED') returning id`;
	const [read] =
		await sql`insert into tasks(lead_id,task_type,status) values(${lead.id},'BIZ_READ_POST','QUEUED') returning id`;
	await sql`insert into task_dry_runs(task_id,status,verification_json) values(${read.id},'DONE','{"confirmed":true}')`;
	await sql`insert into tasks(lead_id,task_type,status,created_at) values(${lead.id},'BIZ_COMMENT','QUEUED','2029-01-15T10:00:00Z')`;
}

async function login() {
	const { handlers } = await import("../src/auth");
	const endpoint = "http://localhost:3000/api/auth/";
	const cookies = (response: Response) =>
		response.headers
			.getSetCookie()
			.map((c) => c.split(";")[0])
			.join("; ");
	const csrf = await handlers.GET(new NextRequest(`${endpoint}csrf`));
	const { csrfToken } = await csrf.json();
	const signed = await handlers.POST(
		new NextRequest(`${endpoint}callback/credentials`, {
			method: "POST",
			headers: { cookie: cookies(csrf) },
			body: new URLSearchParams({
				email,
				password: String(password),
				csrfToken,
			}),
		}),
	);
	const session = await handlers.GET(
		new NextRequest(`${endpoint}session`, {
			headers: { cookie: cookies(signed) },
		}),
	);
	assert.equal((await session.json()).user?.email, email);
}

async function verify() {
	const { schedule } = await import("../worker/scheduler/reservations");
	const [counts] = await sql`select (select count(*)::int from users) as users,
	(select count(*)::int from leads) as leads, (select count(*)::int from tasks) as tasks,
	(select count(*)::int from studio_projects) as projects, (select count(*)::int from project_photos) as photos,
	(select count(*)::int from ready_simulations where task_type='BIZ_COMMENT') as ready,
	(select global_kill_switch from brand_settings where id=1) as stopped`;
	assert.deepEqual(counts, {
		users: 1,
		leads: 1,
		tasks: 2,
		projects: 1,
		photos: 2,
		ready: 1,
		stopped: true,
	});
	assert.deepEqual(await schedule(new Date("2030-01-15T10:00:00Z")), []);
	for (const photo of await sql`select file_path, sha256 from project_photos`) {
		assert.equal(
			createHash("sha256")
				.update(await readPhoto(photo.file_path))
				.digest("hex"),
			photo.sha256,
		);
	}
	await login();
	console.log("OK", counts, "SHA-256, NextAuth, global_kill_switch");
}

try {
	assert.equal(
		(await sql`select current_database() as name`)[0].name,
		database,
	);
	if (mode === "seed") await seed(password);
	else {
		assert.equal(mode, "verify");
		await verify();
	}
} finally {
	await sql.end();
}
