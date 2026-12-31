import { sql } from "../../../../../../shared/db";
import { storePhoto } from "../../../../../../worker/portfolio/storage";
import { type Context, failure, index, secured } from "../../common";

export function POST(request: Request, context: Context) {
	return secured(context, async (id) => {
		if (
			!request.headers.get("content-type")?.startsWith("multipart/form-data;")
		)
			return failure(415, "Wybierz plik zdjęcia.");
		const limit = 10 * 1024 * 1024 + 64 * 1024;
		const length = Number(request.headers.get("content-length"));
		if (length > limit)
			return failure(413, "Maksymalny rozmiar zdjęcia to 10 MB.");
		if (!(await sql`select id from studio_projects where id=${id}`).length)
			return failure(404, "Nie znaleziono projektu.");
		const reader = request.body?.getReader();
		if (!reader) return failure(422, "Brak pliku.");
		const chunks: Uint8Array[] = [];
		let size = 0;
		while (true) {
			const chunk = await reader.read();
			if (chunk.done) break;
			size += chunk.value.byteLength;
			if (size > limit) {
				await reader.cancel();
				return failure(413, "Maksymalny rozmiar zdjęcia to 10 MB.");
			}
			chunks.push(chunk.value);
		}
		const form = await new Response(Buffer.concat(chunks), {
			headers: request.headers,
		})
			.formData()
			.catch(() => null);
		const file = form?.get("file");
		if (!(file instanceof File)) return failure(422, "Brak pliku.");
		const result = await storePhoto(id, file);
		if (result.kind === "invalid")
			return failure(
				422,
				"Wymagany JPG, PNG lub WebP do 10 MB i 40 megapikseli.",
			);
		if (result.kind === "duplicate")
			return failure(409, "To zdjęcie jest już w portfolio.");
		return index(result.id, 201);
	});
}
