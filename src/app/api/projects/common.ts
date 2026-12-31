import { z } from "zod";
import { indexPhoto } from "../../../../worker/portfolio/index-photo";
import { authorized } from "../../../auth";

export type Context = { params: Promise<{ id: string }> };
export function failure(status: number, error: string) {
	return Response.json({ error }, { status });
}
export function secured(
	context: Context,
	run: (id: string) => Promise<Response>,
) {
	return authorized(["ADMIN", "OPERATOR"], async () => {
		const { id } = await context.params;
		if (!z.uuid().safeParse(id).success)
			return failure(404, "Nie znaleziono wpisu.");
		return run(id);
	});
}
export async function body(request: Request) {
	if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
		return null;
	return request.json().catch(() => null);
}
export async function index(id: string, status = 200) {
	try {
		await indexPhoto(id);
		return Response.json({ id }, { status });
	} catch {
		return failure(
			503,
			"Zdjęcie zapisano, ale nie udało się go zindeksować. Ponów indeksację.",
		);
	}
}
