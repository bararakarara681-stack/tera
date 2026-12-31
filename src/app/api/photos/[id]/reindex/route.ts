import { sql } from "../../../../../../shared/db";
import {
	type Context,
	failure,
	index,
	secured,
} from "../../../projects/common";

export function POST(_request: Request, context: Context) {
	return secured(context, async (id) => {
		if (!(await sql`select id from project_photos where id=${id}`).length)
			return failure(404, "Brak zdjęcia.");
		return index(id);
	});
}
