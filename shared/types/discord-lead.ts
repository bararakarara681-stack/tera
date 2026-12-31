export interface AlertEmbed {
	title?: string | null;
	description?: string | null;
	color?: number | null;
	url?: string | null;
	fields?: readonly { name: string; value: string }[];
}

export interface AlertMessage {
	id: string;
	channelId: string;
	content: string;
	embeds: readonly AlertEmbed[];
}

export type ParseResult =
	| { kind: "ignored" }
	| { kind: "invalid"; reason: string }
	| { kind: "lead"; value: DiscordLeadPayload };

export type ProductionConfidence = "niska" | "srednia" | "wysoka";

export interface DiscordLeadPayload {
	discordMessageId: string;
	discordChannelId: string;
	embedColor: number | null;
	leadTier: string | null;
	postUrl: string;
	canonicalPostUrl: string;
	fbGroupId: string;
	fbPostId: string;
	jobTitle: string;
	jobDescriptionClean: string;
	furnitureType: string | null;
	jobSummary: string | null;
	missingDetailsNote: string | null;
	location: string | null;
	groupName: string | null;
	estimatedPriceRaw: string | null;
	estimatedPriceMin: number | null;
	estimatedPriceMax: number | null;
	priceSpreadRatio: number | null;
	currency: "PLN";
	productionCostRaw: string | null;
	productionCostMin: number | null;
	productionCostMax: number | null;
	productionConfidence: ProductionConfidence | null;
	costBreakdownRaw: string | null;
	distanceKm: number | null;
	distanceOrigin: string | null;
	initialCommentsCount: number | null;
	postPublishedAt: string | null;
	duplicateWarning: boolean;
	extraFieldsJson: Record<string, string>;
	rawEmbedJson: Record<string, unknown>;
}
