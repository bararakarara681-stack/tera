import { test, expect } from "vitest";
import { decide, simulation } from "../worker/tasks/business";
import type { Observation } from "../worker/tasks/action-adapter";

const task = { id: "test", lead_id: "lead", task_type: "BIZ_COMMENT" };
const base = await simulation.inspect(task);
function check(changes: Partial<Observation>, task_type = "BIZ_COMMENT") {
	return decide({ ...task, task_type }, { ...base, ...changes });
}
test("post restrictions and uncertainty stop the sequence", () => {
	expect(check({ post: "forbidden" }, "BIZ_READ_POST")).toEqual({
		status: "SKIPPED",
		reason: "POST_FORBIDS_OFFERS",
	});
	expect(check({ post: "missing" })).toMatchObject({ status: "SKIPPED" });
	expect(check({ mention: "existing" })).toMatchObject({ status: "SKIPPED" });
	expect(check({ mention: "unknown" })).toMatchObject({
		status: "NEEDS_HUMAN",
	});
	expect(check({ session: "challenge" })).toMatchObject({
		status: "NEEDS_HUMAN",
	});
	expect(check({ effect: "unknown" })).toMatchObject({ status: "NEEDS_HUMAN" });
	expect(check({ effect: "confirmed" })).toEqual({
		status: "DONE",
		reason: "ALREADY_CONFIRMED",
	});
});
test("comment sender policy is independent of private messages", () => {
	expect(check({})).toEqual({ status: "PERFORM", sender: "page" });
	expect(check({ page: false })).toEqual({
		status: "PERFORM",
		sender: "personal_biz",
	});
	expect(check({ page: false, mode: "PAGE_ONLY" })).toMatchObject({
		status: "NEEDS_HUMAN",
	});
	expect(check({ mode: "PERSONAL_ONLY" })).toEqual({
		status: "PERFORM",
		sender: "personal_biz",
	});
	expect(check({ mode: "PAGE_ONLY" }, "BIZ_DM")).toEqual({
		status: "PERFORM",
		sender: "personal_biz",
	});
	expect(check({ dm: "pin" }, "BIZ_DM")).toEqual({
		status: "NEEDS_HUMAN",
		reason: "BLOCKED_BY_PIN",
	});
	expect(check({ dm: "missing" }, "BIZ_DM")).toEqual({
		status: "DONE",
		reason: "NO_MESSAGE_BUTTON",
	});
});
test("missing thumbnail or unlinked studio mention holds the collaborator action", () => {
	for (const attachment of [
		{ thumbnail: false, linkedMention: true },
		{ thumbnail: true, linkedMention: false },
	]) {
		expect(check({ attachment }, "CHILD_COMMENT_WITH_PHOTO")).toEqual({
			status: "NEEDS_HUMAN",
			reason: "MENTION_OR_UPLOAD_FAILED",
		});
	}
});
