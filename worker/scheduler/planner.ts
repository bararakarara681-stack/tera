import { DateTime } from "luxon";

export type Account = {
	code: string;
	role: "BIZ" | "CHILD";
	status: "ACTIVE" | "DISABLED" | "NEEDS_HUMAN";
	stage: number;
	comment_limit: number;
	dm_limit: number;
	participating: boolean;
};
type Operation = {
	lead_id: string;
	task_type: string;
	fb_group_id: string | null;
};
export type Slot = Operation & { at: Date; code: string };
export type TaskPlan = { at: Date; code: string } | null;
const zone = "Europe/Warsaw";
const local = (date: Date) => DateTime.fromJSDate(date, { zone });

export function plan(
	task: Operation & { reservations: Slot[] },
	accounts: Account[],
	now: Date,
): TaskPlan {
	const child = task.task_type === "CHILD_COMMENT_WITH_PHOTO";
	const read = task.task_type === "BIZ_READ_POST";
	const dm = task.task_type === "BIZ_DM";
	const candidates = [];
	for (const a of accounts) {
		if (
			!a.participating ||
			a.status !== "ACTIVE" ||
			a.role !== (child ? "CHILD" : "BIZ")
		)
			continue;
		const limit = read ? Infinity : dm ? a.dm_limit : a.comment_limit;
		if (!limit) continue;
		const advanced = a.stage === 2;
		const siblings = task.reservations.filter(
			(s) => s.lead_id === task.lead_id && s.task_type === task.task_type,
		);
		if (
			child &&
			(siblings.some((s) => s.code === a.code) ||
				siblings.length >= (advanced ? 3 : 2))
		)
			continue;
		const used = task.reservations.filter(
			(s) => s.code === a.code && s.task_type === task.task_type,
		);
		let at = local(now);
		if (!read && !dm && task.fb_group_id) {
			for (const s of used) {
				if (s.fb_group_id === task.fb_group_id)
					at = DateTime.max(
						at,
						local(s.at).plus({ hours: advanced ? 48 : 72 }),
					);
			}
		}
		for (;;) {
			const start = at
				.startOf("day")
				.set({ hour: 8, minute: advanced ? 0 : 30 });
			const end = start.set({ hour: advanced ? 21 : 20, minute: 30 });
			at = DateTime.max(at, start);
			if (
				at < end &&
				used.filter((s) => at.hasSame(local(s.at), "day")).length < limit
			)
				break;
			at = start.plus({ days: 1 });
		}
		candidates.push({ code: a.code, at: at.toJSDate(), load: used.length });
	}
	const first = candidates.sort(
		(a, b) =>
			a.at.getTime() - b.at.getTime() ||
			a.load - b.load ||
			a.code.localeCompare(b.code),
	)[0];
	return first ? { code: first.code, at: first.at } : null;
}
