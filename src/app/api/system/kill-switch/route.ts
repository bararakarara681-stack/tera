import { z } from "zod";
import { authorized } from "../../../../auth";
import { sql } from "../../../../../shared/db";

export function POST(request: Request) {
	return authorized(["ADMIN"], async (user) => {
		if (
			request.headers.get("content-type")?.split(";")[0] !== "application/json"
		)
			return new Response(null, { status: 415 });
		const input = z
			.strictObject({ global_kill_switch: z.boolean() })
			.safeParse(await request.json().catch(() => null));
		if (!input.success)
			return Response.json(
				{ error: "INVALID_SETTINGS", field: "global_kill_switch" },
				{ status: 422 },
			);
		const stopped = input.data.global_kill_switch;
		await sql.begin(async (tx) => {
			const [current] =
				await tx`select global_kill_switch from brand_settings where id=1 for update`;
			if (current.global_kill_switch === stopped) return;
			await tx`update brand_settings set global_kill_switch=${stopped},updated_at=now() where id=1`;
			await tx`insert into audit_logs(user_id,level,event_code) values(${user.id},'SECURITY',${stopped ? "KILL_SWITCH_ON" : "KILL_SWITCH_OFF"})`;
		});
		return Response.json(input.data);
	});
}
