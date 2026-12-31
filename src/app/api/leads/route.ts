import { authorized } from "@/auth";
import { sql } from "../../../../shared/db";
import { ingest } from "../../../../shared/leads/ingest";
import { canonicalizePostUrl } from "../../../../worker/discord/parser";
import { z } from "zod";
export function GET(req: Request) {
	return authorized(["ADMIN", "OPERATOR"], async () => {
		const query = new URL(req.url).searchParams;
		const filters = z
			.object({
				status: z.string().optional(),
				lead_tier: z.string().optional(),
				fb_group_id: z.string().optional(),
				production_confidence: z.string().optional(),
				duplicate_warning: z.enum(["true", "false"]).optional(),
				min_distance_km: z.coerce.number().nonnegative().optional(),
				max_distance_km: z.coerce.number().nonnegative().optional(),
			})
			.safeParse(Object.fromEntries(query));
		if (!filters.success)
			return Response.json({ error: "Niepoprawne filtry." }, { status: 422 });
		const f = filters.data;
		const rows =
			await sql`select * from (select id,status,created_at as "createdAt",
 fb_group_id as "fbGroupId",location,post_published_at as "postPublishedAt",
 payload->>'jobTitle' as "jobTitle",payload->>'leadTier' as "leadTier",
 payload->>'groupName' as "groupName",payload->>'furnitureType' as "furnitureType",
 payload->>'productionConfidence' as "productionConfidence",
 (payload->>'distanceKm')::float8 as "distanceKm",
 (coalesce((payload->>'duplicateWarning')::boolean,false) or possible_duplicate_of_lead_id is not null) as "duplicateWarning"
 from leads) summary
 where (${f.status ?? null}::text is null or status=${f.status ?? null})
 and (${f.lead_tier ?? null}::text is null or "leadTier"=${f.lead_tier ?? null})
 and (${f.fb_group_id ?? null}::text is null or "fbGroupId"=${f.fb_group_id ?? null})
 and (${f.production_confidence ?? null}::text is null or "productionConfidence"=${f.production_confidence ?? null})
 and (${f.duplicate_warning ?? null}::boolean is null or "duplicateWarning"=${f.duplicate_warning ?? null}::boolean)
 and (${f.min_distance_km ?? null}::float8 is null or "distanceKm">=${f.min_distance_km ?? null})
 and (${f.max_distance_km ?? null}::float8 is null or "distanceKm"<=${f.max_distance_km ?? null})
 order by "createdAt" desc`;
		return Response.json(rows);
	});
}
const manual = z.strictObject({
	postUrl: z.string().trim().max(2048),
	jobTitle: z.string().trim().min(1).max(256),
	jobDescriptionClean: z.string().trim().min(1).max(5000),
	leadTier: z.string().trim().min(1).max(80),
	postPublishedAt: z.iso.datetime(),
});
export function POST(req: Request) {
	return authorized(["ADMIN", "OPERATOR"], async (user) => {
		const input = manual.safeParse(
			req.headers.get("content-type")?.startsWith("application/json")
				? await req.json().catch(() => null)
				: null,
		);
		const url = input.success && canonicalizePostUrl(input.data.postUrl);
		if (!url || !input.success)
			return Response.json(
				{ error: "Sprawdź dane i adres posta w grupie Facebook." },
				{ status: 422 },
			);
		const [, , fbGroupId, , fbPostId] = new URL(url).pathname.split("/");
		const result = await ingest(
			{
				...input.data,
				canonicalPostUrl: url,
				fbGroupId,
				fbPostId,
				discordMessageId: null,
				discordChannelId: null,
				embedColor: null,
				furnitureType: null,
				jobSummary: null,
				missingDetailsNote: null,
				location: null,
				groupName: null,
				estimatedPriceRaw: null,
				estimatedPriceMin: null,
				estimatedPriceMax: null,
				priceSpreadRatio: null,
				currency: "PLN",
				productionCostRaw: null,
				productionCostMin: null,
				productionCostMax: null,
				productionConfidence: null,
				costBreakdownRaw: null,
				distanceKm: null,
				distanceOrigin: null,
				initialCommentsCount: null,
				duplicateWarning: false,
				extraFieldsJson: {},
				rawEmbedJson: {},
			},
			new Date(),
			user.id,
		);
		return result.kind === "created"
			? Response.json({ id: result.id }, { status: 201 })
			: Response.json({ error: "Post jest już na liście." }, { status: 409 });
	});
}
