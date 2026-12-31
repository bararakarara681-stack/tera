import { z } from "zod";
import { authorized } from "@/auth";
import { sql } from "../../../../../shared/db";
const schema = z.strictObject({
	revision: z.int().nonnegative(),
	status: z.enum(["ACTIVE", "DISABLED", "NEEDS_HUMAN"]),
	stage: z.int().min(0).max(2),
	participating: z.boolean(),
	comment_limit: z.int().nonnegative(),
	dm_limit: z.int().nonnegative(),
	reviewed: z.boolean().optional(),
});
export function PATCH(
	request: Request,
	{ params }: { params: Promise<{ id: string }> },
) {
	return authorized(["ADMIN"], async (user) => {
		if (
			request.headers.get("content-type")?.split(";")[0] !== "application/json"
		)
			return new Response(null, { status: 415 });
		const parsed = schema.safeParse(await request.json().catch(() => null));
		const invalid = () =>
			Response.json({ error: "INVALID_ACCOUNT" }, { status: 422 });
		if (!parsed.success) return invalid();
		const { id } = await params;
		const { revision, reviewed, ...data } = parsed.data;
		return sql.begin(async (tx) => {
			const [current] =
				await tx`select * from accounts where code=${id} for update`;
			if (!current) return new Response(null, { status: 404 });
			if (current.revision !== revision)
				return Response.json({ error: "STALE_ACCOUNT" }, { status: 409 });
			const biz = current.role === "BIZ",
				high = data.stage === 2;
			if (
				(data.status === "ACTIVE" && !data.participating) ||
				data.comment_limit > (biz ? (high ? 12 : 5) : high ? 4 : 2) ||
				data.dm_limit > (biz ? (high ? 8 : 3) : 0)
			)
				return invalid();
			if (
				current.status === "NEEDS_HUMAN" &&
				data.status !== "NEEDS_HUMAN" &&
				!reviewed
			)
				return invalid();
			const [updated] =
				await tx`update accounts set ${tx(data)},revision=revision+1 where code=${id} returning *`;
			await tx`update tasks set scheduled_for=null where account_code=${id} and not exists(select 1 from task_dry_runs where task_id=tasks.id)`;
			await tx`insert into audit_logs(user_id,account_code,event_code,level,metadata_json) values(${user.id},${id},'ACCOUNT_UPDATED','SECURITY',${JSON.stringify({ ...data, reviewed: !!reviewed })}::jsonb)`;
			return Response.json(updated);
		});
	});
}
