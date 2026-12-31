import { z } from "zod";
import { sql } from "../../../../shared/db";
import { authorized } from "../../../auth";

const settingsSchema = z
	.strictObject({
		max_distance_km: z.int().min(0).max(40000),
		max_lead_age_hours: z.int().min(1).max(8760),
		allowed_lead_tiers: z
			.array(z.string().trim().min(1).max(100))
			.min(1)
			.max(100),
		max_auto_price_spread_ratio: z.number().min(1),
	})
	.partial()
	.refine((fields) => Object.keys(fields).length > 0);

export function GET() {
	return authorized(["ADMIN"], async () => {
		const [settings] = await sql`select * from brand_settings where id=1`;
		return Response.json(settings);
	});
}

export function PATCH(request: Request) {
	return authorized(["ADMIN"], async (user) => {
		if (
			request.headers.get("content-type")?.split(";")[0] !== "application/json"
		)
			return new Response(null, { status: 415 });
		const result = settingsSchema.safeParse(
			await request.json().catch(() => null),
		);
		if (!result.success)
			return Response.json({ error: "INVALID_SETTINGS" }, { status: 422 });
		const settings = await sql.begin(async (tx) => {
			const [updated] =
				await tx`update brand_settings set ${tx(result.data)}, updated_at=now() where id=1 returning *`;
			await tx`insert into audit_logs(user_id,event_code,metadata_json) values (${user.id},'SETTINGS_UPDATED',${JSON.stringify({ fields: Object.keys(result.data) })}::jsonb)`;
			return updated;
		});
		return Response.json(settings);
	});
}
