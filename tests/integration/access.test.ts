import { randomUUID } from "node:crypto";
import { hash } from "bcryptjs";
import { expect, test, vi } from "vitest";
import { sql } from "../../shared/db";
import { PATCH } from "../../src/app/api/settings/route";
import { authorized } from "../../src/auth";

const session = vi.hoisted(() => ({ id: "" }));
vi.mock("next-auth", () => ({
	default: () => ({
		auth: async () => (session.id ? { user: { id: session.id } } : null),
	}),
}));

test("only active panel users can read data, only administrators can change settings", async () => {
	const read = () =>
		authorized(["ADMIN", "OPERATOR"], async (user) => Response.json(user));
	expect((await read()).status).toBe(401);
	const email = `${randomUUID()}@example.test`;
	const password = randomUUID();
	const digest = await hash(password, 4);
	const [{ id }] =
		await sql`insert into users(email,password_hash) values (${email},${digest}) returning id`;
	try {
		session.id = id;
		expect((await read()).status).toBe(200);
		const update = await PATCH(
			new Request("http://localhost/api/settings", {
				method: "PATCH",
				body: "{}",
			}),
		);
		expect(update.status).toBe(403);
		await sql`update users set role='ADMIN' where id=${id}`;
		const [{ allowed_lead_tiers }] =
			await sql`select allowed_lead_tiers from brand_settings where id=1`;
		const result = await PATCH(
			new Request("http://localhost/api/settings", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ allowed_lead_tiers }),
			}),
		);
		expect(result.status).toBe(200);
		expect(await result.json()).toMatchObject({ allowed_lead_tiers });
		expect(
			await sql`select id from audit_logs where user_id=${id} and event_code='SETTINGS_UPDATED'`,
		).toHaveLength(1);
		await sql`update users set active=false where email=${email}`;
		expect((await read()).status).toBe(401);
	} finally {
		session.id = "";
		await sql`delete from audit_logs where user_id=${id}`;
		await sql`delete from users where email=${email}`;
	}
});

test("health reports a stopped worker after heartbeat expiry", async () => {
	const { heartbeat, checkHealth } = await import("../../shared/heartbeat");
	await heartbeat();
	const health = await checkHealth();
	expect(health).toMatchObject({ database: true, redis: true, worker: true });
	expect((await checkHealth(Date.now() + 90000)).worker).toBe(false);
});

test("lead read model separates production costs from the client estimate", async () => {
	const payload = { productionCostMin: 200, estimatedPriceMin: 500 };
	const url = `https://www.facebook.com/groups/123/permalink/${randomUUID()}/`;
	try {
		const [row] =
			await sql`insert into leads(canonical_post_url,payload,status) values(${url},${JSON.stringify(payload)}::jsonb,'SKIPPED') returning production_cost_min,estimated_price_min`;
		expect(row).toMatchObject({
			production_cost_min: 200,
			estimated_price_min: 500,
		});
	} finally {
		await sql`delete from leads where canonical_post_url=${url}`;
	}
});
test("kill switch requires an active admin and audits only transitions", async () => {
	const { POST } = await import("../../src/app/api/system/kill-switch/route");
	const set = (value: unknown) =>
		POST(
			new Request("http://localhost/api/system/kill-switch", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ global_kill_switch: value }),
			}),
		);
	expect((await set(true)).status).toBe(401);
	const [{ id }] =
		await sql`insert into users(email,password_hash) values(${randomUUID() + "@example.test"},'disabled') returning id`;
	const [{ global_kill_switch: before }] =
		await sql`select global_kill_switch from brand_settings`;
	try {
		session.id = id;
		expect((await set(true)).status).toBe(403);
		await sql`update users set role='ADMIN' where id=${id}`;
		expect((await set("false")).status).toBe(422);
		for (const value of [!before, !before, before]) {
			const response = await set(value);
			expect(response.status).toBe(200);
			expect(await response.json()).toMatchObject({
				global_kill_switch: value,
			});
		}
		expect(
			await sql`select id from audit_logs where user_id=${id} and level='SECURITY'`,
		).toHaveLength(2);
	} finally {
		session.id = "";
		await sql`update brand_settings set global_kill_switch=${before}`;
		await sql`delete from audit_logs where user_id=${id}`;
		await sql`delete from users where id=${id}`;
	}
});

test("only active panel users can download private traces", async () => {
	const { GET } = await import("../../src/app/api/artifacts/[...path]/route");
	const { mkdir, writeFile, rm } = await import("node:fs/promises");
	const task = randomUUID();
	const path = ["traces", task, "trace.zip"];
	const dir = `storage/traces/${task}`;
	const get = () =>
		GET(new Request("http://localhost/api/artifacts/" + path.join("/")), {
			params: Promise.resolve({ path }),
		});
	expect((await get()).status).toBe(401);
	const [{ id }] =
		await sql`insert into users(email,password_hash) values(${randomUUID() + "@example.test"},'disabled') returning id`;
	try {
		await mkdir(dir, { recursive: true });
		await writeFile(dir + "/trace.zip", "synthetic");
		session.id = id;
		const response = await get();
		expect(response.status).toBe(200);
		expect(response.headers.get("cache-control")).toContain("no-store");
		expect(await response.text()).toBe("synthetic");
		await sql`update users set active=false where id=${id}`;
		expect((await get()).status).toBe(401);
	} finally {
		session.id = "";
		await rm(dir, { recursive: true, force: true });
		await sql`delete from users where id=${id}`;
	}
});
