import type { DiscordLeadPayload } from "../types/discord-lead";
type Input = Pick<
	DiscordLeadPayload,
	| "leadTier"
	| "distanceKm"
	| "postPublishedAt"
	| "priceSpreadRatio"
	| "productionConfidence"
	| "duplicateWarning"
>;
export interface Settings {
	allowed_lead_tiers: string[];
	max_distance_km: number;
	max_lead_age_hours: number;
	require_manual_low_confidence: boolean;
	max_auto_price_spread_ratio: number;
}
export function qualify(lead: Input, s: Settings, now: Date) {
	const rejected: string[] = [],
		review: string[] = [];
	if (!lead.leadTier) review.push("MISSING_TIER");
	else if (!s.allowed_lead_tiers.includes(lead.leadTier))
		rejected.push("TIER_NOT_ALLOWED");
	if (lead.distanceKm !== null && lead.distanceKm > s.max_distance_km)
		rejected.push("TOO_FAR");
	const age = now.getTime() - Date.parse(lead.postPublishedAt ?? "");
	if (!Number.isFinite(age) || age < 0) review.push("INVALID_POST_DATE");
	else if (age > s.max_lead_age_hours * 3600000) rejected.push("TOO_OLD");
	if (lead.duplicateWarning) review.push("POSSIBLE_GROUP_DUPLICATE");
	if (
		s.require_manual_low_confidence &&
		(lead.productionConfidence === "niska" ||
			(lead.priceSpreadRatio ?? 0) >= s.max_auto_price_spread_ratio)
	)
		review.push("LOW_PRICE_CONFIDENCE");
	// Stage 1 never dispatches external actions, even if a future mode is configured.
	return {
		status: rejected.length ? "SKIPPED" : "AWAITING_APPROVAL",
		reasons: [...rejected, ...review],
	};
}
