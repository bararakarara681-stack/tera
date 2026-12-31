import { z } from "zod";
import { sql } from "../../../../shared/db";
import { authorized } from "../../../auth";
import { body, failure } from "./common";

export function GET() {
	return authorized(["ADMIN", "OPERATOR"], async () => {
		const projects =
			await sql`select s.id,s.name,s.category,s.short_summary as "shortSummary",s.approved_for_sharing as "approvedForSharing",
 coalesce(jsonb_agg(jsonb_build_object('id',p.id,'detectedFeatures',p.detected_features,
 'description',p.vlm_description,'indexedAt',p.indexed_at,'usageCount30d',p.usage_count_30d)
 order by p.created_at desc) filter(where p.id is not null),'[]') as photos
 from studio_projects s left join project_photos p on p.project_id=s.id group by s.id order by s.created_at desc`;
		return Response.json(projects);
	});
}
const project = z.strictObject({
	name: z.string().trim().min(1).max(120),
	category: z.string().trim().min(1).max(80),
	shortSummary: z.string().trim().max(800).default(""),
});
export function POST(request: Request) {
	return authorized(["ADMIN", "OPERATOR"], async () => {
		const result = project.safeParse(await body(request));
		if (!result.success)
			return failure(422, "Sprawdź nazwę, kategorię i opis.");
		const { name, category, shortSummary } = result.data;
		const [row] =
			await sql`insert into studio_projects(name,category,short_summary) values(${name},${category},${shortSummary}) returning id,name,category,approved_for_sharing as "approvedForSharing"`;
		return Response.json(row, { status: 201 });
	});
}
