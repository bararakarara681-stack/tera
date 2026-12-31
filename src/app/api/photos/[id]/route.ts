import { z } from "zod";
import { sql } from "../../../../../shared/db";
import { tags } from "../../../../../worker/portfolio/index-photo";
import { readPhoto } from "../../../../../worker/portfolio/storage";
import {
	body,
	type Context,
	failure,
	index,
	secured,
} from "../../projects/common";

export function GET(_request: Request, context: Context) {
	return secured(context, async (id) => {
		const [row] =
			await sql`select file_path from project_photos where id=${id}`;
		const bytes = row && (await readPhoto(row.file_path).catch(() => null));
		if (!bytes) return failure(404, "Brak zdjęcia.");
		return new Response(new Uint8Array(bytes), {
			headers: {
				"Content-Type": "image/jpeg",
				"Cache-Control": "private, no-store",
				"X-Content-Type-Options": "nosniff",
			},
		});
	});
}

export function PATCH(request: Request, context: Context) {
	return secured(context, async (id) => {
		const result = z
			.strictObject({ detectedFeatures: tags })
			.safeParse(await body(request));
		if (!result.success)
			return failure(422, "Wpisz do 32 tagów, każdy do 64 znaków.");
		const values = [...new Set(result.data.detectedFeatures)];
		const rows =
			await sql`update project_photos set manual_features=${values}::text[],detected_features=${values}::text[],indexed_at=null,embedding=null where id=${id} returning id`;
		if (!rows.length) return failure(404, "Brak zdjęcia.");
		return index(id);
	});
}
