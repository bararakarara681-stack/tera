import { test, expect } from "vitest";
import { plan, type Account } from "../worker/scheduler/planner";
const business: Account = {
	code: "business",
	role: "BIZ",
	status: "ACTIVE",
	stage: 0,
	comment_limit: 3,
	dm_limit: 2,
	participating: true,
};
const task = {
	lead_id: "l",
	task_type: "BIZ_DM",
	fb_group_id: "group",
	reservations: [],
};
test.each([
	["2026-03-28", "2026-03-29T06:30:00.000Z"],
	["2026-10-24", "2026-10-25T07:30:00.000Z"],
])("Warsaw next window after %s", (day, expected) => {
	expect(
		plan(task, [business], new Date(day + "T21:00Z"))?.at.toISOString(),
	).toBe(expected);
});
test("daily reservations and group spacing carry forward", () => {
	const now = new Date("2026-06-01T10:00Z");
	const slot = { ...task, code: business.code, at: now };
	expect(
		plan(
			{ ...task, reservations: [slot, slot] },
			[business],
			now,
		)?.at.toISOString(),
	).toBe("2026-06-02T06:30:00.000Z");
	const comment = { ...task, task_type: "BIZ_COMMENT" };
	expect(
		plan(
			{ ...comment, reservations: [{ ...slot, task_type: comment.task_type }] },
			[business],
			now,
		)?.at.toISOString(),
	).toBe("2026-06-04T10:00:00.000Z");
	expect(plan(task, [{ ...business, status: "NEEDS_HUMAN" }], now)).toBeNull();
});
