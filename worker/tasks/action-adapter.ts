export type Task = {
	id: string;
	lead_id: string;
	task_type: string;
	account_code?: string;
};
export type Observation = {
	attachment?: { thumbnail: boolean; linkedMention: boolean };
	session: "active" | "challenge";
	post: "open" | "missing" | "forbidden" | "closed";
	mention: "none" | "existing" | "unknown";
	page: boolean;
	personal: boolean;
	mode: "PAGE_ONLY" | "PERSONAL_ONLY" | "PAGE_FIRST_FALLBACK_PERSONAL";
	dm: "available" | "pin" | "missing";
	effect: "absent" | "confirmed" | "unknown";
};
export type ValidatedTask = Task & {
	sender: "page" | "personal_biz" | "child";
};
export interface ActionAdapter {
	inspect(task: Task): Promise<Observation>;
	perform(task: ValidatedTask): Promise<Observation>;
}
