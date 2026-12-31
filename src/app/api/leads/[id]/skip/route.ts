import { authorized } from "@/auth";
import { sql } from "../../../../../../shared/db";
import { z } from "zod";
export function POST(
	req: Request,
	context: { params: Promise<{ id: string }> },
) {
	return authorized(["ADMIN", "OPERATOR"], async (user) => {
		const { id } = await context.params;
		const input = z
			.object({ reason: z.string().trim().min(1).max(500) })
			.safeParse(
				req.headers.get("content-type")?.startsWith("application/json")
					? await req.json().catch(() => null)
					: null,
			);
		if (!input.success || !z.uuid().safeParse(id).success)
			return Response.json(
				{ error: "Sprawdź powód pominięcia." },
				{ status: 422 },
			);
		const changed = await sql.begin(async (tx) => {
			const result =
				await tx`update leads set status='SKIPPED',decision_reason=${input.data.reason},updated_at=now() where id=${id} and status in ('NEW','AWAITING_APPROVAL') returning id`;
			if (!result.length) return false;
			await tx`update tasks set status='SKIPPED' where lead_id=${id} and status='PENDING_APPROVAL'`;
			await tx`insert into audit_logs(lead_id,user_id,event_code) values(${id},${user.id},'LEAD_SKIPPED')`;
			return true;
		});
		return changed
			? Response.json({ id, status: "SKIPPED" })
			: Response.json(
					{ error: "Odśwież listę i sprawdź stan leada." },
					{ status: 409 },
				);
	});
}
