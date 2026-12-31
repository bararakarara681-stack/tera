import { useEffect, useState } from "react";
import type { DiscordLeadPayload } from "../../../shared/types/discord-lead";

export type Lead = Omit<
	DiscordLeadPayload,
	"discordMessageId" | "discordChannelId"
> & {
	id: string;
	status: string;
	decisionReason: string | null;
	createdAt: string;
	possibleDuplicateOfLeadId: string | null;
};
export type LeadRow = Pick<
	Lead,
	| "id"
	| "status"
	| "jobTitle"
	| "location"
	| "leadTier"
	| "fbGroupId"
	| "groupName"
	| "productionConfidence"
	| "distanceKm"
	| "duplicateWarning"
	| "postPublishedAt"
>;
export const statuses: Record<string, string> = {
	NEW: "Nowy",
	QUEUED: "W kolejce",
	ANALYZING: "W analizie",
	AWAITING_APPROVAL: "Do oceny",
	SKIPPED: "Pominięty",
};
export function Badge({ status }: { status: string }) {
	return (
		<span className={`badge ${status}`}>{statuses[status] ?? status}</span>
	);
}
export function localDate(value: string | null) {
	return value
		? new Date(value).toLocaleString("pl-PL", {
				timeZone: "Europe/Warsaw",
				dateStyle: "medium",
				timeStyle: "short",
			})
		: "—";
}
export async function request<T>(path: string, body?: unknown): Promise<T> {
	const res = await fetch(
		`/api/leads${path}`,
		body
			? {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(body),
				}
			: { cache: "no-store" },
	);
	if (res.status === 401) window.location.replace("/login");
	if (!res.ok) {
		const error = (await res.json().catch(() => ({})))?.error;
		throw new Error(
			typeof error === "string"
				? error
				: "Nie udało się wykonać operacji. Spróbuj ponownie.",
		);
	}
	return res.json();
}
export function useLeadData<T>(path: string) {
	const [data, setData] = useState<T>();
	const [error, setError] = useState("");
	const [revision, setRevision] = useState(0);
	useEffect(() => {
		let current = true;
		request<T>(path + (revision ? `?refresh=${revision}` : ""))
			.then((value) => {
				if (current) {
					setData(value);
					setError("");
				}
			})
			.catch(() => {
				if (current) setError("Nie udało się pobrać danych. Odśwież stronę.");
			});
		return () => {
			current = false;
		};
	}, [path, revision]);
	return { data, error, refresh: () => setRevision((r) => r + 1) };
}
