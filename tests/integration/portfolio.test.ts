import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import sharp from "sharp";
import { expect, test, vi } from "vitest";
import { sql } from "../../shared/db";
import { POST as reindex } from "../../src/app/api/photos/[id]/reindex/route";
import { PATCH as tag, GET as view } from "../../src/app/api/photos/[id]/route";
import { POST as upload } from "../../src/app/api/projects/[id]/photos/route";
import { PATCH as approve } from "../../src/app/api/projects/[id]/route";
import { POST as create, GET as list } from "../../src/app/api/projects/route";
import { photoPath } from "../../worker/portfolio/storage";

vi.mock("../../src/auth", () => ({
	authorized: (_roles: string[], fn: () => Promise<Response>) => fn(),
}));
const model = vi.hoisted(() => ({
	offlineMode: vi.fn(() => true),
	jsonModel: vi.fn(),
	embed: vi.fn(),
}));
vi.mock("../../shared/ai", () => model);
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
function json(body: unknown) {
	return new Request("http://localhost/api/projects", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
}
test("private photos lose metadata and can be retagged, reindexed and approved", async () => {
	const name = randomUUID();
	const response = await create(json({ name, category: "kuchnia" }));
	expect(response.status).toBe(201);
	const project = await response.json();
	const context = ctx(project.id);
	async function send(bytes: Uint8Array) {
		const form = new FormData();
		form.append(
			"file",
			new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }),
			"photo.jpg",
		);
		return upload(
			new Request("http://localhost/api/projects", {
				method: "POST",
				body: form,
			}),
			context,
		);
	}
	try {
		expect(project.approvedForSharing).toBe(false);
		expect((await send(Buffer.from("not an image"))).status).toBe(422);
		const source = await sharp({
			create: {
				width: 2300,
				height: 500,
				channels: 3,
				background: `#${name.slice(0, 6)}`,
			},
		})
			.withMetadata({ orientation: 6 })
			.jpeg()
			.toBuffer();
		const added = await send(source);
		expect(added.status).toBe(201);
		const photo = await added.json();
		const photoCtx = ctx(photo.id);
		const jpeg = await view(new Request("http://localhost"), photoCtx);
		const metadata = await sharp(
			Buffer.from(await jpeg.arrayBuffer()),
		).metadata();
		expect(metadata.exif).toBeUndefined();
		expect(metadata.height).toBe(2048);
		expect((await send(source)).status).toBe(409);
		expect(model.embed).not.toHaveBeenCalled();
		model.offlineMode.mockReturnValue(false);
		model.jsonModel.mockResolvedValue({
			shot_type: "DETAIL",
			vlm_description: "Białe fronty.",
			detected_features: ["fronty"],
			has_curved_elements: true,
			has_sloped_ceiling: false,
			has_bench_seat: false,
		});
		model.embed.mockResolvedValue(new Array(1536).fill(0.1));
		expect((await reindex(json({}), photoCtx)).status).toBe(200);
		const [indexed] =
			await sql`select vector_dims(embedding) as dims,detected_features from project_photos where id=${photo.id}`;
		expect(indexed).toMatchObject({
			dims: 1536,
			detected_features: ["fronty", "zaoblenia"],
		});
		expect(model.embed).toHaveBeenCalledWith(
			expect.stringContaining("zaoblenia"),
		);

		expect(
			(await tag(json({ detectedFeatures: ["zaoblenia"] }), photoCtx)).status,
		).toBe(200);
		expect((await reindex(json({}), photoCtx)).status).toBe(200);
		expect(
			(await approve(json({ approvedForSharing: true }), context)).status,
		).toBe(200);
		const projects = await (await list()).json();
		expect(projects).toContainEqual(
			expect.objectContaining({
				id: project.id,
				approvedForSharing: true,
				photos: [
					expect.objectContaining({
						detectedFeatures: ["zaoblenia"],
						indexedAt: expect.any(String),
					}),
				],
			}),
		);
		expect(
			(await approve(json({ approvedForSharing: false }), context)).status,
		).toBe(200);
		expect(() => photoPath("../outside.jpg")).toThrow();
	} finally {
		const photos =
			await sql`select file_path from project_photos where project_id=${project.id}`;
		for (const p of photos) await unlink(photoPath(p.file_path));
		await sql`delete from studio_projects where id=${project.id}`;
	}
});
