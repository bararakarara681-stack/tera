import { z } from "zod";
import type { LeadInput } from "../leads/ingest";

const optionalText = z.string().nullable();
const contextSchema = z.strictObject({
	jobTitle: z.string(),
	jobDescriptionClean: z.string(),
	furnitureType: optionalText,
	jobSummary: optionalText,
	missingDetailsNote: optionalText,
	location: optionalText,
	groupName: optionalText,
	timelineHint: optionalText,
	hasWideEstimateRange: z.boolean(),
});
export type ClientSafeLeadContext = z.infer<typeof contextSchema>;

export interface Draft {
	type: "BIZ_COMMENT" | "BIZ_DM" | "CHILD_COMMENT";
	text: string;
}
export interface Settings {
	portfolio_url: string;
	phone_number: string;
	studio_display_name?: string;
	max_auto_price_spread_ratio?: number;
}
export type ValidationResult =
	{ ok: true; text: string } | { ok: false; error: string };

export function forbidden(text: string, lead?: LeadInput): boolean {
	const normalized = text
		.normalize("NFKC")
		.replace(/\p{Cf}/gu, "")
		.toLowerCase();
	if (
		/(?:odległoś|odleglos|komentarz(?:e|y|ów)?\s*[:=]?\s*\d|\d\s*komentarz|duplikat|\d\s*(?:km\b|kilometr)|\b(?:pln|eur|usd|złot\p{L}*)\b|[€$])/u.test(
			normalized,
		)
	)
		return true;
	const compact = normalized.replace(/[\s.,_'"’–—-]+/g, "");
	if (
		/kosztprodukc|pewność|pewnosc|pewnylead|potencjalnylead|marża|marza|składnikikoszt|skladnikikoszt|transport|productioncost|costbreakdown|rawembed|leadtier|distancekm|\d(?:zł|zl|pln|tys)|(?:pln|zł)\d/.test(
			compact,
		)
	)
		return true;
	const amounts = [
		lead?.productionCostMin,
		lead?.productionCostMax,
		lead?.estimatedPriceMin,
		lead?.estimatedPriceMax,
		...(lead?.costBreakdownRaw
			?.replace(/(?<=\d)[\s.]+(?=\d)/g, "")
			.match(/\d+/g) ?? []),
	];
	const numbers = normalized.replace(/(?<=\d)[\s.,_’'-]+(?=\d)/gu, "");
	for (const match of numbers.matchAll(/\d+/gu)) {
		if (amounts.some((a) => a != null && String(a) === match[0])) return true;
		if (
			match[0].length >= 3 &&
			!/^\s*(mm|cm|m)\b/u.test(numbers.slice(match.index + match[0].length))
		)
			return true;
	}
	return false;
}

export function checkedContext(
	input: ClientSafeLeadContext,
	lead?: LeadInput,
): ClientSafeLeadContext {
	const parsed = contextSchema.safeParse(input);
	if (
		!parsed.success ||
		Object.values(parsed.data).some(
			(v) => typeof v === "string" && forbidden(v, lead),
		)
	)
		throw new Error("FINANCIAL_LEAK_BLOCKED");
	return parsed.data;
}

export function buildClientSafeContext(
	lead: LeadInput,
	maxRatio = 2,
): ClientSafeLeadContext {
	const {
		jobTitle,
		jobDescriptionClean,
		furnitureType,
		jobSummary,
		missingDetailsNote,
		location,
		groupName,
	} = lead;
	return checkedContext(
		{
			jobTitle,
			jobDescriptionClean,
			furnitureType,
			jobSummary,
			missingDetailsNote,
			location,
			groupName,
			timelineHint: null,
			hasWideEstimateRange:
				lead.productionConfidence === "niska" ||
				(lead.priceSpreadRatio ?? 0) >= maxRatio,
		},
		lead,
	);
}

const tokens = {
	BIZ_COMMENT: ["{{PORTFOLIO_URL}}", "{{STUDIO_PHONE}}"],
	BIZ_DM: ["{{ESTIMATED_PRICE}}"],
	CHILD_COMMENT: ["{{STUDIO_MENTION}}"],
};
export const estimateSentence = "Wstępna wycena to {{ESTIMATED_PRICE}}.";
export const disclosure = "Współpracuję z {{STUDIO_MENTION}}";
const invalid = { ok: false, error: "INVALID_DRAFT" } as const;
const badSettings = { ok: false, error: "INVALID_SETTINGS" } as const;
const blocked = { ok: false, error: "FINANCIAL_LEAK_BLOCKED" } as const;

export function draftIssue(
	{ type, text }: Draft,
	context: ClientSafeLeadContext,
	lead?: LeadInput,
): string | null {
	if (
		!Object.hasOwn(tokens, type) ||
		typeof text !== "string" ||
		!text.trim() ||
		text.length > (type === "BIZ_DM" ? 500 : 2000)
	)
		return invalid.error;
	if (forbidden(text, lead)) return blocked.error;
	let body = text;
	for (const token of tokens[type]) {
		if (!body.includes(token)) return invalid.error;
		body = body.replace(token, "");
	}
	if (
		/[{}]|https?:|www\.|\b[\w-]+\.(?:pl|com|net|org|io|test|eu)\b/i.test(body)
	)
		return invalid.error;
	if (type === "BIZ_DM") {
		if (
			!text.includes(estimateSentence) ||
			!["post", "projekt", "produkc", "montaż"].every((word) =>
				text.toLowerCase().includes(word),
			) ||
			!/(dzień dobry|witam|cześć)/iu.test(text)
		)
			return invalid.error;
		if (
			(context.hasWideEstimateRange || context.missingDetailsNote) &&
			(!/orientacyjn/iu.test(text) || !/pomiar/iu.test(text))
		)
			return invalid.error;
	}
	if (type === "CHILD_COMMENT" && !text.startsWith(`${disclosure}.`))
		return invalid.error;
	return null;
}

function verifiedPrice(lead: LeadInput) {
	const raw = lead.estimatedPriceRaw;
	const match = raw?.match(
		/^(\d{1,3}(?:[ \u00a0\u202f]\d{3})*|\d+)[ \u00a0\u202f]*[-–—][ \u00a0\u202f]*(\d{1,3}(?:[ \u00a0\u202f]\d{3})*|\d+)[ \u00a0\u202f]*(?:zł|pln)$/iu,
	);
	if (!match || lead.currency !== "PLN") return null;
	const [min, max] = match.slice(1).map((s) => Number(s.replace(/\s/g, "")));
	if (
		min <= 0 ||
		min > max ||
		!Number.isSafeInteger(max) ||
		min !== lead.estimatedPriceMin ||
		max !== lead.estimatedPriceMax
	)
		return null;
	return raw;
}

export function validateAndResolve(
	draft: Draft,
	lead: LeadInput,
	settings: Settings,
): ValidationResult {
	let context: ClientSafeLeadContext;
	try {
		context = buildClientSafeContext(
			lead,
			settings.max_auto_price_spread_ratio,
		);
	} catch {
		return blocked;
	}
	const error = draftIssue(draft, context, lead);
	if (error) return { ok: false, error };
	const { type, text } = draft;
	if (type === "BIZ_DM") {
		const price = verifiedPrice(lead);
		if (
			price &&
			lead.estimatedPriceMin === lead.productionCostMin &&
			lead.estimatedPriceMax === lead.productionCostMax
		)
			return blocked;
		if (!price) return { ok: false, error: "INVALID_PRICE" };
		const resolved = text.replace("{{ESTIMATED_PRICE}}", price);
		if (resolved.length > 500) return invalid;
		// Remove exactly the trusted insertion before checking the final body.
		if (forbidden(resolved.replace(price, ""), lead)) return blocked;
		return { ok: true, text: resolved };
	}
	if (type === "CHILD_COMMENT") {
		const name = settings.studio_display_name ?? "Proportio Studio";
		if (!/^[\p{L} -]{1,80}$/u.test(name) || forbidden(name)) return badSettings;
		return { ok: true, text: text.replace("{{STUDIO_MENTION}}", `@${name}`) };
	}
	const { portfolio_url: url, phone_number: phone } = settings;
	if (
		!z.url({ protocol: /^https$/ }).safeParse(url).success ||
		/[\s{}]/.test(url) ||
		!/^(?:\+48 ?)?(?:\d{3} ?){2}\d{3}$/.test(phone)
	)
		return badSettings;
	return {
		ok: true,
		text: text
			.replace("{{PORTFOLIO_URL}}", () => url)
			.replace("{{STUDIO_PHONE}}", phone),
	};
}
