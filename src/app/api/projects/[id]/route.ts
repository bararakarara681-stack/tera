import { z } from "zod";
import { sql } from "../../../../../shared/db";
import { body, type Context, failure, secured } from "../common";

export function PATCH(request: Request, context: Context) {
	return secured(context, async (id) => {
		const result = z
			.strictObject({ approvedForSharing: z.boolean() })
			.safeParse(await body(request));
		if (!result.success) return failure(422, "Sprawdź zgodę na publikację.");
		const [row] =
			await sql`update studio_projects set approved_for_sharing=${result.data.approvedForSharing} where id=${id} returning id,approved_for_sharing as "approvedForSharing"`;
		return row ? Response.json(row) : failure(404, "Nie znaleziono projektu.");
	});
}
