import { randomUUID } from "node:crypto";
import { hash } from "bcryptjs";
import { expect, test, vi } from "vitest";
import { sql } from "../../shared/db";
import { authorized } from "../../src/auth";
import { PATCH } from "../../src/app/api/settings/route";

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
		await sql`update users set active=false where email=${email}`;
		expect((await read()).status).toBe(401);
	} finally {
		session.id = "";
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
