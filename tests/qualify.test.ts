import { test, expect } from "vitest";
import { qualify } from "../shared/leads/qualify";
const settings = {
	allowed_lead_tiers: ["Pewny lead"],
	max_distance_km: 200,
	max_lead_age_hours: 24,
	max_auto_price_spread_ratio: 2,
	require_manual_low_confidence: true,
};
test("checks inclusive limits and preserves simultaneous warnings", () => {
	const now = new Date("2026-01-02T00:00Z");
	const lead = {
		distanceKm: 200,
		leadTier: "Pewny lead",
		postPublishedAt: "2026-01-01T00:00Z",
		priceSpreadRatio: 2,
		duplicateWarning: true,
		productionConfidence: null,
	};
	expect(qualify(lead, settings, now)).toEqual({
		status: "AWAITING_APPROVAL",
		reasons: ["POSSIBLE_GROUP_DUPLICATE", "LOW_PRICE_CONFIDENCE"],
	});
	for (const patch of [
		{ distanceKm: 201 },
		{ postPublishedAt: "2025-12-31T23:00Z" },
		{ leadTier: "Potencjalny lead" },
	])
		expect(qualify({ ...lead, ...patch }, settings, now).status).toBe(
			"SKIPPED",
		);
	expect(
		qualify({ ...lead, postPublishedAt: null }, settings, now).reasons,
	).toContain("INVALID_POST_DATE");
});
test.each([
	[true, "wysoka", 1.5, ["POSSIBLE_GROUP_DUPLICATE"]],
	[false, "niska", 1.5, ["LOW_PRICE_CONFIDENCE"]],
	[false, "wysoka", 2, ["LOW_PRICE_CONFIDENCE"]],
	[false, "wysoka", 1.5, []],
] as const)(
	"independent thresholds %s %s %s",
	(duplicateWarning, productionConfidence, priceSpreadRatio, reasons) => {
		const now = new Date();
		expect(
			qualify(
				{
					postPublishedAt: now.toISOString(),
					leadTier: "Pewny lead",
					distanceKm: null,
					duplicateWarning,
					productionConfidence,
					priceSpreadRatio,
				},
				settings,
				now,
			).reasons,
		).toEqual(reasons);
	},
);
