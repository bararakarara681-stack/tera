import { beforeEach, expect, test, vi } from "vitest";
import { matchPhotos, photoDecision } from "../worker/ai/photo-matcher";

const { sql, offlineMode, embed, jsonModel, readPhoto } = vi.hoisted(() => ({
	sql: vi.fn(),
	offlineMode: vi.fn(),
	embed: vi.fn(),
	jsonModel: vi.fn(),
	readPhoto: vi.fn(),
}));
vi.mock("../shared/db", () => ({ sql }));
vi.mock("../shared/ai", () => ({ offlineMode, embed, jsonModel }));
vi.mock("../worker/portfolio/storage", () => ({ readPhoto }));
vi.mock("sharp", () => ({
	default: () => ({
		resize: () => ({
			jpeg: () => ({ toBuffer: async () => Buffer.from("thumb") }),
		}),
	}),
}));
const scope = {
	subScopes: ["kuchnia z wyspą", "szafa pod skosem"],
	mandatoryConstraints: ["zaoblenia"],
	timelineHint: null,
	missingInfo: [],
};
const candidate = {
	id: "a",
	project_id: "A",
	name: "kuchnia",
	category: "kuchnia",
	features_tags: ["wyspa"],
	detected_features: ["zaoblenia"],
	usage_count_30d: 0,
	similarity: 0.65,
	file_path: "a.jpg",
};
beforeEach(() => {
	vi.resetAllMocks();
	offlineMode.mockReturnValue(true);
	embed.mockResolvedValue([1]);
	sql.mockResolvedValue([candidate]);
});
test("dobiera różne projekty zgodne z cechą obowiązkową, pomija prostą kuchnię z najwyższą oceną", async () => {
	sql.mockResolvedValue([
		{
			...candidate,
			id: "plain",
			project_id: "C",
			detected_features: [],
			similarity: 0.99,
		},
		candidate,
		{
			...candidate,
			id: "b",
			project_id: "B",
			category: "szafa",
			name: "szafa",
			features_tags: ["skosy"],
		},
		{ ...candidate, id: "extra", category: "szafa", name: "szafa" },
	]);
	const photos = await matchPhotos(scope, "101", 3);
	expect(photos.map((p) => p.photoId)).toEqual(["a", "b"]);
	expect(photos.map((p) => p.projectId)).toEqual(["A", "B"]);
	expect(photos.every((p) => photoDecision(p.confidence) === "review")).toBe(
		true,
	);
	expect(embed).not.toHaveBeenCalled();
	expect(jsonModel).not.toHaveBeenCalled();
});
test.each([
	[0.549, "reject"],
	[0.55, "review"],
	[0.779, "review"],
	[0.78, "accept"],
] as const)("próg %s oznacza %s", (value, expected) =>
	expect(photoDecision(value)).toBe(expected),
);

test("model może wskazać wyłącznie pokazany plik z wystarczającą oceną", async () => {
	offlineMode.mockReturnValue(false);
	const response = {
		selected_photo_id: "a",
		match_confidence: 0.8,
		rationale: "Dobrze widoczne krawędzie",
		visible_detail_to_mention: "zaoblenia",
	};
	for (const variant of [
		{ selected_photo_id: "obcy" },
		{ match_confidence: 0.4 },
	]) {
		jsonModel.mockResolvedValue({ ...response, ...variant });
		expect(await matchPhotos(scope, "101", 1)).toEqual([]);
	}
	jsonModel.mockResolvedValue(response);
	expect(await matchPhotos(scope, "101", 1)).toMatchObject([
		{ photoId: "a", confidence: 0.8, visibleDetail: "zaoblenia" },
	]);
});
