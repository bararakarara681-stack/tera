import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { sql } from "../../shared/db";

const directory = join(process.cwd(), "storage/media/processed");
export function photoPath(filePath: string) {
	if (!/^[a-f0-9-]{36}\.jpg$/.test(filePath))
		throw new Error("Invalid photo path");
	return join(directory, filePath);
}

export async function readPhoto(filePath: string): Promise<Buffer> {
	return readFile(photoPath(filePath), {
		flag: constants.O_RDONLY | constants.O_NOFOLLOW,
	});
}

const formats = new Map([
	["image/jpeg", "jpeg"],
	["image/png", "png"],
	["image/webp", "webp"],
]);
async function processPhoto(file: File) {
	if (!formats.has(file.type) || file.size > 10 * 1024 * 1024 || !file.size)
		return null;
	const image = sharp(Buffer.from(await file.arrayBuffer()), {
		limitInputPixels: 40000000,
	});
	const metadata = await image.metadata();
	if (formats.get(file.type) !== metadata.format || (metadata.pages ?? 1) > 1)
		return null;
	return image
		.rotate()
		.resize({
			width: 2048,
			height: 2048,
			fit: "inside",
			withoutEnlargement: true,
		})
		.flatten({ background: "white" })
		.jpeg({ quality: 85 })
		.toBuffer();
}

export async function storePhoto(projectId: string, file: File) {
	const buffer = await processPhoto(file).catch(() => null);
	if (!buffer) return { kind: "invalid" } as const;
	const hash = createHash("sha256").update(buffer).digest("hex");
	const id = randomUUID();
	const filename = `${id}.jpg`;
	await mkdir(directory, { recursive: true });
	const path = photoPath(filename);
	await writeFile(path, buffer, { flag: "wx", mode: 0o600 });
	let row: unknown;
	try {
		[row] =
			await sql`insert into project_photos(id,project_id,file_path,sha256) values(${id},${projectId},${filename},${hash}) on conflict(sha256) do nothing returning id`;
	} catch (error) {
		await unlink(path);
		throw error;
	}
	if (!row) {
		await unlink(path);
		return { kind: "duplicate" } as const;
	}
	return { kind: "created", id } as const;
}
