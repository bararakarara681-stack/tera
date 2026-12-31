import { test, expect } from "vitest";
import {
	mkdtemp,
	mkdir,
	writeFile,
	symlink,
	utimes,
	rm,
	readFile,
	stat,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { artifactResponse } from "../shared/artifacts";
import { purgeArtifacts } from "../worker/ops/retention";

test("private files expire by kind, links cannot escape storage", async () => {
	const root = await mkdtemp(join(tmpdir(), "studio-"));
	const id = randomUUID();
	const now = Date.now();
	const day = 86400000;
	try {
		const zip = ["traces", id, "trace.zip"];
		const png = ["evidence", id, "before.png"];
		for (const path of [zip, png]) {
			await mkdir(join(root, path[0], id), { recursive: true });
			await writeFile(join(root, ...path), "synthetic");
			await utimes(
				join(root, ...path),
				new Date(now - 15 * day),
				new Date(now - 15 * day),
			);
		}
		const read = (path: string[], time = now) =>
			artifactResponse(path, root, time);
		const file = await read(zip, now - day);
		expect(file.headers.get("content-disposition")).toContain("attachment");
		expect(await file.text()).toBe("synthetic");
		expect((await read(zip)).status).toBe(404);
		expect(await (await read(png)).text()).toBe("synthetic");
		const outside = join(root, "private.png");
		await writeFile(outside, "private");
		await symlink(outside, join(root, "evidence", id, "after.png"));
		const linked = randomUUID();
		await symlink(join(root, "evidence", id), join(root, "evidence", linked));
		for (const path of [
			["evidence", linked, "before.png"],
			["evidence", id, "after.png"],
			["evidence", "..", "private.png"],
			["media", id, "before.png"],
		])
			expect((await read(path)).status).toBe(404);
		expect(await purgeArtifacts(root, now)).toBe(1);
		await expect(stat(join(root, ...zip))).rejects.toMatchObject({
			code: "ENOENT",
		});
		expect(await purgeArtifacts(root, now + 76 * day)).toBe(1);
		expect(await readFile(outside, "utf8")).toBe("private");
		expect(await purgeArtifacts(root, now + 76 * day)).toBe(0);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
