import { DateTime } from "luxon";
import type {
	AlertMessage,
	ParseResult,
	ProductionConfidence,
} from "../../shared/types/discord-lead";

function post(input: string) {
	const match =
		/^https?:\/\/(?:www\.)?facebook\.com\/groups\/([\w.-]+)\/(?:posts|permalink)\/(\d+)\/?(?:[?#]\S*)?$/i.exec(
			input.trim(),
		);
	if (!match || match[1] === ".." || match[1] === ".") return null;
	const [, fbGroupId, fbPostId] = match;
	return {
		postUrl: input,
		fbGroupId,
		fbPostId,
		canonicalPostUrl: `https://www.facebook.com/groups/${fbGroupId}/permalink/${fbPostId}/`,
	};
}

export function canonicalizePostUrl(input: string): string | null {
	return post(input)?.canonicalPostUrl ?? null;
}

const known = new Set([
	"rodzaj mebli",
	"koszt produkcji (szacunek)",
	"sugerowana wycena dla klienta",
	"odległość",
	"lokalizacja",
	"komentarze",
	"grupa",
	"data posta",
	"podsumowanie zlecenia",
	"składniki kosztu",
]);

function range(value: string | null) {
	const m =
		/^(\d+)[–—-](\d+)(?:zł|pln)(?:\(pewność:(niska|średnia|srednia|wysoka)\))?$/i.exec(
			value?.replace(/\s/g, "") ?? "",
		);
	if (!m) return null;
	const min = Number(m[1]),
		max = Number(m[2]);
	if (min <= 0 || min > max || max > 2147483647) return null;
	const confidence = m[3]?.toLowerCase().replace("ś", "s") as
		| ProductionConfidence
		| undefined;
	return { min, max, confidence };
}

export function parseAlert(message: AlertMessage): ParseResult {
	const embed = message.embeds[0];
	const link =
		message.content
			.match(/https?:\/\/[^\s<>]+/gi)
			?.map(post)
			.find(Boolean) ?? post(embed?.url ?? "");
	if (!embed)
		return link
			? { kind: "invalid", reason: "MISSING_EMBED" }
			: { kind: "ignored" };
	if (!link) return { kind: "invalid", reason: "MISSING_POST_URL" };
	const title = embed.title?.trim() ?? "";
	const split = title.indexOf(":");
	const leadTier = split > 0 ? title.slice(0, split).trim() : null;
	const rest = title.slice(split + 1).trim();
	const prefix = rest.match(
		/^(Pewny lead|Potencjalny lead)(?: \(niepewne\))?:\s*/u,
	);
	const jobTitle =
		prefix && prefix[1] === leadTier ? rest.slice(prefix[0].length) : rest;
	if (!jobTitle || !embed.description?.trim())
		return { kind: "invalid", reason: "MISSING_JOB" };
	const description = embed.description.trim();
	const jobDescriptionClean = description
		.replace(
			/(?:^|(?<=[.!?\n]))\s*[^.!?\n]*(?:wklejony dwukrotnie|powielon[ya]|duplikat)[^.!?\n]*[.!?]?/giu,
			"",
		)
		.trim();
	const fields = new Map<string, string>();
	const extras = new Map<string, string>();
	for (const { name, value } of embed.fields ?? []) {
		const key = name
			.normalize("NFKC")
			.trim()
			.toLowerCase()
			.replace(/\s+/gu, " ")
			.replace(/\s*:\s*$/u, "");
		if (fields.has(key)) return { kind: "invalid", reason: "DUPLICATE_FIELD" };
		if (known.has(key)) fields.set(key, value.trim());
		else extras.set(name, value);
	}
	const field = (key: string) => fields.get(key) || null;
	const estimatedPriceRaw = field("sugerowana wycena dla klienta");
	const productionCostRaw = field("koszt produkcji (szacunek)");
	const price = range(estimatedPriceRaw),
		cost = range(productionCostRaw);
	const distance = field("odległość")?.match(/^(\d+)\s*km(?:\s+od\s+(.+))?$/i);
	const jobSummary = field("podsumowanie zlecenia");
	const comments = field("komentarze");
	const dateRaw = field("data posta");
	const format = "dd.MM.yyyy, HH:mm";
	const date = DateTime.fromFormat(dateRaw ?? "", format, {
		zone: "Europe/Warsaw",
	});
	const postPublishedAt =
		date.isValid &&
		date.toFormat(format) === dateRaw &&
		date.getPossibleOffsets().length === 1
			? date.toUTC().toISO({ suppressMilliseconds: true })
			: null;
	return {
		kind: "lead",
		value: {
			...link,
			discordMessageId: message.id,
			discordChannelId: message.channelId,
			embedColor: embed.color ?? null,
			leadTier,
			jobTitle,
			jobDescriptionClean,
			duplicateWarning: jobDescriptionClean !== description,
			furnitureType: field("rodzaj mebli"),
			jobSummary,
			missingDetailsNote:
				jobSummary?.match(/\bBrak\b[^.!?]+[.!?]?/iu)?.[0] ?? null,
			location: field("lokalizacja"),
			groupName: field("grupa"),
			estimatedPriceRaw,
			estimatedPriceMin: price?.min ?? null,
			estimatedPriceMax: price?.max ?? null,
			priceSpreadRatio: price ? price.max / price.min : null,
			currency: "PLN",
			productionCostRaw,
			productionCostMin: cost?.min ?? null,
			productionCostMax: cost?.max ?? null,
			productionConfidence: cost?.confidence ?? null,
			costBreakdownRaw: field("składniki kosztu"),
			distanceKm: distance ? Number(distance[1]) : null,
			distanceOrigin: distance?.[2]?.replace(/^Radomska$/i, "Radomsko") ?? null,
			initialCommentsCount:
				comments && /^\d+$/.test(comments) ? Number(comments) : null,
			postPublishedAt,
			extraFieldsJson: Object.fromEntries(extras),
			rawEmbedJson: { ...embed },
		},
	};
}
