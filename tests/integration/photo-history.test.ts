import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { sql } from "../../shared/db";
import { matchPhotos } from "../../worker/ai/photo-matcher";

test("zgoda, indeksacja i 60 dni przerwy w tej samej grupie", async () => {
	vi.stubEnv("LLM_API_KEY", "");
	const id = randomUUID();
	const scope = {
		subScopes: ["kuchnia"],
		mandatoryConstraints: [id],
		timelineHint: null,
		missingInfo: [],
	};
	const run = () => matchPhotos(scope, "101", 1);
	try {
		await sql`insert into studio_projects(id,name,category) values(${id},${id},'kuchnia')`;
		await sql`insert into project_photos(id,project_id,file_path,sha256,detected_features) values(${id},${id},${id},${id},${[id]})`;
		expect(await run()).toEqual([]);
		await sql`update project_photos set indexed_at=now() where id=${id}`;
		expect(await run()).toEqual([]);
		await sql`update studio_projects set approved_for_sharing=true where id=${id}`;
		expect(await run()).toMatchObject([{ photoId: id }]);
		await sql`insert into photo_group_usage(photo_id,fb_group_id,used_at) values (${id},'101',now()-interval '59 days')`;
		expect(await run()).toEqual([]);
		expect(await matchPhotos(scope, "102", 1)).toMatchObject([{ photoId: id }]);
		await sql`update photo_group_usage set used_at=now()-interval '60 days' where photo_id=${id}`;
		expect(await run()).toMatchObject([{ photoId: id }]);
	} finally {
		vi.unstubAllEnvs();
		await sql`delete from photo_group_usage where photo_id=${id}`;
		await sql`delete from studio_projects where id=${id}`;
	}
});
