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
