import type {
	ActionAdapter,
	Observation,
	Task,
	ValidatedTask,
} from "./action-adapter";

export const simulation: ActionAdapter = {
	async inspect() {
		return {
			session: "active",
			attachment: { thumbnail: true, linkedMention: true },
			post: "open",
			mention: "none",
			page: true,
			personal: true,
			mode: "PAGE_FIRST_FALLBACK_PERSONAL",
			dm: "available",
			effect: "absent",
		};
	},
	async perform(task) {
		return { ...(await this.inspect(task)), effect: "confirmed" };
	},
};

type Decision =
	| { status: "DONE" | "SKIPPED" | "NEEDS_HUMAN"; reason: string }
	| { status: "PERFORM"; sender: ValidatedTask["sender"] };
export function decide(task: Task, view: Observation): Decision {
	const stop = (reason: string) => ({ status: "NEEDS_HUMAN" as const, reason });
	const skip = (reason: string) => ({ status: "SKIPPED" as const, reason });
	if (view.session !== "active") return stop("SESSION_CHALLENGE");
	if (view.effect === "unknown") return stop("UNCERTAIN_EFFECT");
	if (
		task.task_type === "CHILD_COMMENT_WITH_PHOTO" &&
		(!view.attachment?.thumbnail || !view.attachment.linkedMention)
	)
		return stop("MENTION_OR_UPLOAD_FAILED");
	if (view.effect === "confirmed")
		return { status: "DONE", reason: "ALREADY_CONFIRMED" };
	if (view.post === "forbidden") return skip("POST_FORBIDS_OFFERS");
	if (view.post !== "open") return skip("POST_UNAVAILABLE");
	switch (task.task_type) {
		case "BIZ_READ_POST":
		case "BIZ_COMMENT": {
			if (view.mention === "unknown") return stop("MENTION_UNKNOWN");
			if (view.mention === "existing") return skip("ALREADY_MENTIONED");
			const sender =
				view.page && view.mode !== "PERSONAL_ONLY"
					? "page"
					: view.personal && view.mode !== "PAGE_ONLY"
						? "personal_biz"
						: null;
			if (!sender) return stop("NO_AUTHORIZED_SENDER");
			return task.task_type === "BIZ_READ_POST"
				? { status: "DONE", reason: "POST_CHECKED" }
				: { status: "PERFORM", sender };
		}
		case "BIZ_DM":
			if (!view.personal) return stop("NO_AUTHORIZED_SENDER");
			if (view.dm === "pin") return stop("BLOCKED_BY_PIN");
			if (view.dm === "missing")
				return { status: "DONE", reason: "NO_MESSAGE_BUTTON" };
			return { status: "PERFORM", sender: "personal_biz" };
		case "CHILD_COMMENT_WITH_PHOTO":
			return { status: "PERFORM", sender: "child" };
		default:
			return stop("UNKNOWN_TASK");
	}
}
