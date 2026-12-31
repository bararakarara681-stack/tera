import { authorized } from "@/auth";
import { sql } from "../../../../../shared/db";
import { z } from "zod";
export function GET(
	_req: Request,
	context: { params: Promise<{ id: string }> },
) {
	return authorized(["ADMIN", "OPERATOR"], async () => {
		const { id } = await context.params;
		if (z.uuid().safeParse(id).success) {
			const [row] =
				await sql`select id,status,decision_reason as "decisionReason",created_at as "createdAt",possible_duplicate_of_lead_id as "possibleDuplicateOfLeadId",payload from leads where id=${id}`;
			if (row) {
				const { payload, ...data } = row;
				return Response.json({
					...payload,
					...data,
					duplicateWarning: !!(
						payload.duplicateWarning || data.possibleDuplicateOfLeadId
					),
				});
			}
		}
		return Response.json({ error: "Nie znaleziono leada." }, { status: 404 });
	});
}
