import { constants } from "node:fs";
import { lstat, open, realpath } from "node:fs/promises";
import { resolve } from "node:path";
import { Readable } from "node:stream";
import { z } from "zod";

export const artifacts = [
	{ folder: "evidence", name: "before.png", days: 90, label: "Przed" },
	{ folder: "evidence", name: "after.png", days: 90, label: "Po" },
	{ folder: "traces", name: "trace.zip", days: 14, label: "Ślad ZIP" },
] as const;

export async function inspectArtifact(
	path: string[],
	root = "storage",
	now = Date.now(),
) {
	const [folder, id, name] = path;
	const spec = artifacts.find(
		(item) => item.folder === folder && item.name === name,
	);
	if (!spec || path.length !== 3 || !z.uuid().safeParse(id).success)
		return null;
	const file = resolve(root, folder, id, name);
	try {
		if ((await realpath(file)) !== file) return null;
		const info = await lstat(file);
		if (!info.isFile() || info.nlink !== 1) return null;
		return {
			file,
			spec,
			info,
			expired: now - info.mtimeMs > spec.days * 86400000,
		};
	} catch (error) {
		if (
			["ENOENT", "ENOTDIR", "ELOOP"].includes(
				(error as NodeJS.ErrnoException).code ?? "",
			)
		)
			return null;
		throw error;
	}
}
export async function artifactResponse(
	path: string[],
	root = "storage",
	now = Date.now(),
) {
	const missing = () =>
		new Response(null, {
			status: 404,
			headers: { "Cache-Control": "private, no-store" },
		});
	const item = await inspectArtifact(path, root, now);
	if (!item || item.expired) return missing();
	const handle = await open(
		item.file,
		constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
	).catch(() => null);
	if (!handle) return missing();
	let streaming = false;
	try {
		const current = await handle.stat();
		if (
			current.dev !== item.info.dev ||
			current.ino !== item.info.ino ||
			current.nlink !== 1
		)
			return missing();
		const zip = item.spec.folder === "traces";
		const response = new Response(
			Readable.toWeb(handle.createReadStream()) as ReadableStream<Uint8Array>,
			{
				headers: {
					"Content-Type": zip ? "application/zip" : "image/png",
					"Content-Disposition": `${zip ? "attachment" : "inline"}; filename="${item.spec.name}"`,
					"Cache-Control": "private, no-store",
					"X-Content-Type-Options": "nosniff",
					"Content-Security-Policy": "default-src 'none'; sandbox",
				},
			},
		);
		streaming = true;
		return response;
	} finally {
		if (!streaming) await handle.close();
	}
}
