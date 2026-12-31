import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { sql } from "../../shared/db";
import {
	readOffer,
	regenerate,
	editTask,
	approve,
} from "../../shared/leads/approval";
import { receive } from "../../worker/discord/client";
import cases from "../../docs/przyklady/discord.json";

test("edits revalidate the price, stale approvals fail, concurrent acceptance queues only once", async () => {
	vi.stubEnv("LLM_API_KEY", "");
	const actor = {
		id: randomUUID(),
		email: randomUUID() + "@example.test",
		role: "OPERATOR" as const,
	};
	const group = String(Date.now()) + "42";
	await sql`insert into users(id,email,password_hash) values(${actor.id},${actor.email},'disabled')`;
	try {
		const result = await receive(
			{
				...cases[0].message,
				id: group,
				content: "https://facebook.com/groups/" + group + "/posts/1/",
			},
			"100",
			new Date("2026-01-12T09:18:00Z"),
		);
		if (result.kind !== "created") throw Error("missing lead");
		const id = result.id;
		await expect(
			regenerate(
				id,
				{ revision: 0, estimatedPriceMin: 7800, estimatedPriceMax: 11600 },
				actor,
			),
		).rejects.toMatchObject({ status: 422 });
		const first = await regenerate(id, { revision: 0 }, actor);
		expect(first.revision).toBe(1);
		const dm = first.tasks.find((t) => t.type === "BIZ_DM");
		if (!dm) throw Error("missing DM");
		await expect(
			editTask(dm.id, { revision: 1, text: dm.text + " 7800 zł" }, actor),
		).rejects.toMatchObject({ status: 422 });
		const [audit] =
			await sql`select * from audit_logs where lead_id=${id} and event_code='FINANCIAL_LEAK_BLOCKED'`;
		expect(audit.level).toBe("SECURITY");
		expect(JSON.stringify(audit.metadata_json)).not.toContain("7800");
		await editTask(
			dm.id,
			{ revision: 1, text: dm.text + " Zapraszam." },
			actor,
		);
		await expect(approve(id, 1, actor)).rejects.toMatchObject({ status: 409 });
		const results = await Promise.allSettled([
			approve(id, 2, actor),
			approve(id, 2, actor),
		]);
		expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1);
		expect((await readOffer(id)).status).toBe("QUEUED");
		expect(
			await sql`select id from tasks where lead_id=${id} and status='QUEUED' and task_type='BIZ_READ_POST'`,
		).toHaveLength(1);
		await expect(
			editTask(dm.id, { revision: 3, text: dm.text }, actor),
		).rejects.toMatchObject({ status: 409 });
	} finally {
		vi.unstubAllEnvs();
		await sql`delete from audit_logs where lead_id in(select id from leads where fb_group_id=${group})`;
		await sql`delete from leads where fb_group_id=${group}`;
		await sql`delete from users where id=${actor.id}`;
	}
});

test("weryfikuje szczegół w komentarzu po edycji i ponownie sprawdza zgodę przed zatwierdzeniem", async () => {
	vi.stubEnv("LLM_API_KEY", "");
	const actor = { id: randomUUID() };
	const project = randomUUID();
	const group = String(Date.now()) + "57";
	await sql`insert into users(id,email,password_hash) values(${actor.id},${actor.id + "@example.test"},'disabled')`;
	try {
		await sql`insert into studio_projects(id,name,category,approved_for_sharing) values(${project},'szafa hol', 'szafa', true)`;
		await sql`insert into project_photos(id,project_id,file_path,sha256,detected_features,indexed_at) values(${project},${project},${project},${project},array['zaoblenia'],now())`;
		const result = await receive(
			{
				...cases[0].message,
				id: group,
				content: "https://facebook.com/groups/" + group + "/posts/20/",
			},
			"100",
			new Date("2026-01-12T09:18:00Z"),
		);
		if (result.kind !== "created") throw Error("missing lead");
		const first = await regenerate(result.id, { revision: 0 }, actor);
		const photo = first.tasks.find((t) => t.photoId === project);
		if (!photo) throw Error("missing photo");
		await expect(
			editTask(
				photo.id,
				{
					revision: 1,
					text: "Współpracuję z {{STUDIO_MENTION}}. Widać kuchnię.",
				},
				actor,
			),
		).rejects.toMatchObject({ status: 422 });
		const alternative = randomUUID();
		await sql`insert into project_photos(id,project_id,file_path,sha256,detected_features,indexed_at) values(${alternative},${project},${alternative},${alternative},array['zaoblenia'],now())`;
		const next = await editTask(
			photo.id,
			{ revision: 1, photoId: alternative },
			actor,
		);
		expect(next.tasks.find((t) => t.id === photo.id)?.photoId).toBe(
			alternative,
		);
		await expect(approve(result.id, 1, actor)).rejects.toMatchObject({
			status: 409,
		});
		await sql`update studio_projects set approved_for_sharing=false where id=${project}`;
		await expect(approve(result.id, 2, actor)).rejects.toMatchObject({
			status: 422,
		});
		expect((await readOffer(result.id)).status).toBe("AWAITING_APPROVAL");
	} finally {
		vi.unstubAllEnvs();
		await sql`delete from audit_logs where lead_id in(select id from leads where fb_group_id=${group})`;
		await sql`delete from leads where fb_group_id=${group}`;
		await sql`delete from studio_projects where id=${project}`;
		await sql`delete from users where id=${actor.id}`;
	}
});
