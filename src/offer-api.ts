import { z } from "zod";
import { authorized } from "./auth";
import {
	OfferError,
	approve,
	editTask,
	readOffer,
	regenerate,
} from "../shared/leads/approval";

const version = z.strictObject({ revision: z.int().nonnegative() });
const price = z.int().positive().max(2147483647);
const generation = version
	.extend({
		estimatedPriceMin: price.optional(),
		estimatedPriceMax: price.optional(),
	})
	.refine(
		(v) =>
			(v.estimatedPriceMin === undefined) ===
			(v.estimatedPriceMax === undefined),
	);
const edit = version
	.extend({
		text: z.string().trim().min(1).max(4000).optional(),
		photoId: z.uuid().optional(),
	})
	.refine((v) => v.text !== undefined || v.photoId !== undefined);

export function route(action: "offer" | "regenerate" | "approve" | "edit") {
	return (request: Request, { params }: { params: Promise<{ id: string }> }) =>
		authorized(["ADMIN", "OPERATOR"], async (actor) => {
			const { id } = await params;
			if (!z.uuid().safeParse(id).success)
				return Response.json(
					{ error: "Niepoprawny identyfikator." },
					{ status: 422 },
				);
			try {
				if (action === "offer") return Response.json(await readOffer(id));
				const input =
					request.headers.get("content-type")?.split(";")[0] ===
					"application/json"
						? await request.json().catch(() => null)
						: null;
				switch (action) {
					case "edit":
						return Response.json(await editTask(id, edit.parse(input), actor));
					case "regenerate":
						return Response.json(
							await regenerate(id, generation.parse(input), actor),
						);
					case "approve":
						return Response.json(
							await approve(id, version.parse(input).revision, actor),
							{ status: 202 },
						);
				}
			} catch (error) {
				if (error instanceof OfferError)
					return Response.json(
						{ error: error.message },
						{ status: error.status },
					);
				if (error instanceof z.ZodError)
					return Response.json(
						{ error: "Sprawdź dane oferty i wersję." },
						{ status: 422 },
					);
				return Response.json(
					{ error: "Nie udało się przetworzyć oferty. Spróbuj ponownie." },
					{ status: 503 },
				);
			}
		});
}
