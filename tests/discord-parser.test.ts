import { expect, test } from "vitest";
import fixtures from "../docs/przyklady/discord.json";
import { parseAlert } from "../worker/discord/parser";

const { message, expected } = fixtures[0];

test("przyjmuje pakiet i rozdziela wycenę od kosztów wewnętrznych", () => {
	expect(parseAlert(message)).toMatchObject({
		kind: "lead",
		value: {
			...expected,
			extraFieldsJson: { "Dodatkowe pole": "Tylko do użytku wewnętrznego" },
			missingDetailsNote: "Brak wymiarów.",
			costBreakdownRaw: expect.stringContaining("transport: ok. 500 zł."),
			rawEmbedJson: message.embeds[0],
			furnitureType: "Pakiet kilku pomieszczeń",
			jobSummary: "Wymagane zaoblenia. Brak wymiarów.",
			location: "Miasto Testowe",
			groupName: "Grupa testowa",
			fbGroupId: "101",
			fbPostId: "202",
			discordMessageId: "401",
			discordChannelId: "100",
			currency: "PLN",
		},
	});
});

test("usuwa powtórzoną klasę, zachowuje dwukropek opisu i nie zgaduje pewności", () => {
	const second = fixtures[1];
	expect(parseAlert(second.message)).toMatchObject({
		kind: "lead",
		value: { ...second.expected, productionConfidence: null },
	});
	expect(
		parseAlert({
			...message,
			embeds: [{ ...message.embeds[0], title: "Pewny lead: Hol: meble" }],
		}),
	).toMatchObject({ value: { jobTitle: "Hol: meble" } });
});

test("przyjmuje wariant adresu z karty i letni czas w Polsce", () => {
	const embed = {
		...message.embeds[0],
		url: "https://www.facebook.com/groups/56/permalink/78?ref=abc",
		fields: [
			{ name: "  DATA    Posta :", value: "01.07.2026, 12:05" },
			{
				name: "sugerowana wycena dla klienta",
				value: "1\u202f200-2\u00a0400 PLN",
			},
		],
	};
	expect(
		parseAlert({ ...message, content: "", embeds: [embed] }),
	).toMatchObject({
		value: {
			canonicalPostUrl: "https://www.facebook.com/groups/56/permalink/78/",
			postPublishedAt: "2026-07-01T10:05:00Z",
			estimatedPriceMin: 1200,
			estimatedPriceMax: 2400,
		},
	});
	expect(parseAlert({ ...message, embeds: [embed] })).toMatchObject({
		value: { canonicalPostUrl: expected.canonicalPostUrl },
	});
});

test("ignoruje zwykłą wiadomość, odrzuca utraconą kartę, brak posta i obce domeny", () => {
	expect(parseAlert({ ...message, embeds: [], content: "Witaj" }).kind).toBe(
		"ignored",
	);
	expect(parseAlert({ ...message, embeds: [] }).kind).toBe("invalid");
	for (const content of [
		"",
		"https://facebook.com.invalid/groups/1/posts/2",
		"https://example.test/groups/1/posts/2",
	]) {
		expect(parseAlert({ ...message, content }).kind).toBe("invalid");
	}
});

test("nie zgaduje ceny i nie normalizuje nieistniejącej godziny do późniejszej", () => {
	const fields = [
		{ name: "Data posta", value: "29.03.2026, 02:15" },
		{ name: "Sugerowana wycena dla klienta", value: "0–100 zł" },
	];
	expect(
		parseAlert({ ...message, embeds: [{ ...message.embeds[0], fields }] }),
	).toMatchObject({
		value: {
			postPublishedAt: null,
			priceSpreadRatio: null,
			estimatedPriceMin: null,
			estimatedPriceMax: null,
		},
	});
});

test("przyjmuje ostrzeżenie w osobnym wierszu, zachowuje opis i blokuje niejednoznaczną wycenę", () => {
	const embed = message.embeds[0];
	expect(
		parseAlert({
			...message,
			embeds: [{ ...embed, description: "Zabudowa holu\nPost powielony." }],
		}),
	).toMatchObject({
		value: { duplicateWarning: true, jobDescriptionClean: "Zabudowa holu" },
	});
	expect(
		parseAlert({
			...message,
			embeds: [
				{
					...embed,
					fields: [
						...embed.fields,
						{ name: "SUGEROWANA WYCENA DLA KLIENTA", value: "1–2 zł" },
					],
				},
			],
		}).kind,
	).toBe("invalid");
});
