import { monitor } from "./alerts";
import { readdir, realpath, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { artifacts, inspectArtifact } from "../../shared/artifacts";

export async function purgeArtifacts(root = "storage", now = Date.now()) {
	let removed = 0;
	for (const folder of new Set(artifacts.map((item) => item.folder))) {
		const base = resolve(root, folder);
		try {
			if ((await realpath(base)) !== base) continue;
			for (const dir of await readdir(base, { withFileTypes: true })) {
				if (!dir.isDirectory()) continue;
				for (const spec of artifacts) {
					if (spec.folder !== folder) continue;
					const item = await inspectArtifact(
						[folder, dir.name, spec.name],
						root,
						now,
					);
					if (item?.expired) {
						await unlink(item.file);
						removed++;
					}
				}
			}
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
		}
	}
	return removed;
}
export function startRetention() {
	async function sweep() {
		await monitor("ARTIFACT_RETENTION", () => purgeArtifacts());
		setTimeout(sweep, 3600000).unref();
	}
	void sweep();
}
