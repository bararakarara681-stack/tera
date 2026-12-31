import { measurePreparation } from "../preparation";
import type { TransactionSql } from "postgres";
import { sql } from "../db";
import type { PanelUser } from "../db/schema";
import type { LeadInput } from "./ingest";
import { offlineMode } from "../ai";
import {
	type Draft,
	buildClientSafeContext,
	validateAndResolve,
	forbidden,
} from "../security/financial-firewall";
import { extractScope, type Scope } from "../../worker/ai/scope-extractor";
import { assertDistinct, generateDraft } from "../../worker/ai/generator";
import { matchPhotos, type Match } from "../../worker/ai/photo-matcher";

export class OfferError extends Error {
	constructor(
		public status: number,
		message: string,
	) {
		super(message);
	}
}
const conflict = () =>
	new OfferError(409, "Oferta się zmieniła. Odśwież widok.");
const blocked = "FINANCIAL_LEAK_BLOCKED";
const mode = () => (offlineMode() ? "offline" : "online");
type Actor = Pick<PanelUser, "id">;
type Lead = {
	id: string;
	payload: LeadInput;
	revision: number;
	status: string;
	offer_scope: Scope | null;
	offer_mode: string | null;
};
type Task = Draft & {
	id: string;
	resolvedText: string;
	photoId: string | null;
	confidence: number | null;
	rationale: string | null;
	visibleDetail: string | null;
};
async function load(tx: TransactionSql, id: string) {
	const [lead] = await tx<
		Lead[]
	>`select id,payload,revision,status,offer_scope,offer_mode from leads where id=${id} for update`;
	if (!lead) throw new OfferError(404, "Nie znaleziono leada.");
	return lead;
}
async function view(tx: TransactionSql, lead: Lead) {
	const tasks = await tx<
		Task[]
	>`select id,case when task_type='CHILD_COMMENT_WITH_PHOTO' then 'CHILD_COMMENT' else task_type end as type,
 generated_text as text,resolved_text as "resolvedText",selected_photo_id as "photoId",match_confidence as confidence,match_rationale as rationale,visible_detail as "visibleDetail"
 from tasks where lead_id=${lead.id} and task_type<>'BIZ_READ_POST' order by task_type,id`;
	return {
		tasks: Array.from(tasks),
		revision: lead.revision,
		status: lead.status,
		estimatedPriceMin: lead.payload.estimatedPriceMin,
		estimatedPriceMax: lead.payload.estimatedPriceMax,
		mode: lead.offer_mode ?? mode(),
		scope: lead.offer_scope,
	};
}
export function readOffer(id: string) {
	return sql.begin(async (tx) => view(tx, await load(tx, id)));
}
function editable(lead: Lead, revision: number) {
	if (lead.revision !== revision || lead.status !== "AWAITING_APPROVAL")
		throw conflict();
}
function resolve(draft: Draft, lead: LeadInput, maxRatio: number) {
	const result = validateAndResolve(draft, lead, {
		portfolio_url:
			process.env.PORTFOLIO_URL ||
			(offlineMode() ? "https://example.test/realizacje" : ""),
		phone_number:
			process.env.STUDIO_PHONE || (offlineMode() ? "000 000 000" : ""),
		studio_display_name: "Proportio Studio",
		max_auto_price_spread_ratio: maxRatio,
	});
	if (!result.ok) throw Error(result.error);
	return result.text;
}
async function audit(
	id: string,
	actor: Actor,
	run: () => Promise<Awaited<ReturnType<typeof readOffer>>>,
) {
	try {
		return await run();
	} catch (error) {
		if (error instanceof OfferError) throw error;
		const code = error instanceof Error ? error.message : "";
		if (code === blocked) {
			await sql`insert into audit_logs(lead_id,user_id,level,event_code) values(${id},${actor.id},'SECURITY',${blocked})`;
			throw new OfferError(
				422,
				"Zablokowano treść z danymi wewnętrznymi lub niedozwolonymi kwotami.",
			);
		}
		if (code === "INVALID_SETTINGS")
			throw new OfferError(422, "Sprawdź adres portfolio i telefon studia.");
		if (
			[
				"INVALID_DRAFT",
				"INVALID_PRICE",
				"SIMILAR_COMMENT",
				"INVALID_SCOPE",
			].includes(code)
		)
			throw new OfferError(422, "Sprawdź treść, wycenę i wymagane znaczniki.");
		throw error;
	}
}
async function mutate(
	id: string,
	revision: number,
	actor: Actor,
	event: string,
	apply: (tx: TransactionSql, lead: Lead) => Promise<void>,
) {
	return sql.begin(async (tx) => {
		const lead = await load(tx, id);
		editable(lead, revision);
		await apply(tx, lead);
		await tx`update leads set revision=revision+1,updated_at=now() where id=${id}`;
		await tx`insert into audit_logs(lead_id,user_id,event_code,metadata_json) values(${id},${actor.id},${event},jsonb_build_object('revision',${revision + 1}::int))`;
		return view(tx, await load(tx, id));
	});
}

async function verifyPhotos(
	tx: TransactionSql,
	ids: string[],
	group: string,
	required: string[],
) {
	const projects = new Set<string>();
	for (const id of ids) {
		const [photo] =
			await tx`select p.project_id,p.detected_features from project_photos p join studio_projects s on s.id=p.project_id
 where p.id=${id} and s.approved_for_sharing and p.indexed_at is not null and not exists
 (select 1 from photo_group_usage where photo_id=p.id and fb_group_id=${group} and used_at>now()-interval '60 days') for share of s,p`;
		if (
			!photo ||
			projects.has(photo.project_id) ||
			!required.every((tag) =>
				photo.detected_features.some(
					(f: string) => f.toLowerCase().trim() === tag.toLowerCase().trim(),
				),
			)
		)
			throw new OfferError(
				422,
				"Sprawdź zgodę, indeksację, wymagane cechy oraz wcześniejsze użycie zdjęcia i projektu.",
			);
		projects.add(photo.project_id);
	}
}

type Generation = {
	revision: number;
	estimatedPriceMin?: number;
	estimatedPriceMax?: number;
};
export function regenerate(id: string, input: Generation, actor: Actor) {
	return audit(id, actor, async () => {
		// Never hold database locks during network calls. Recheck revision before writing.
		const initial = await sql.begin((tx) => load(tx, id));
		editable(initial, input.revision);
		const payload = initial.payload;
		const { estimatedPriceMin: min, estimatedPriceMax: max } = input;
		if (min !== undefined && max !== undefined) {
			if (
				payload.estimatedPriceMin !== null ||
				payload.estimatedPriceMax !== null
			)
				throw new OfferError(422, "Nie można zastąpić istniejącej wyceny.");
			const internal = [
				payload.productionCostMin,
				payload.productionCostMax,
				...(
					payload.costBreakdownRaw
						?.replace(/(?<=\d)\s+(?=\d)/g, "")
						.match(/\d+/g) ?? []
				).map(Number),
			];
			if (internal.includes(min) || internal.includes(max))
				throw Error(blocked);
			if (min <= 0 || min > max)
				throw new OfferError(422, "Sprawdź granice wyceny.");
			Object.assign(payload, {
				estimatedPriceMin: min,
				estimatedPriceMax: max,
				estimatedPriceRaw:
					[min, max].map((n) => n.toLocaleString("pl-PL")).join("–") + " zł",
				priceSpreadRatio: max / min,
			});
		}
		const [settings] =
			await sql`select max_auto_price_spread_ratio from brand_settings where id=1`;
		const context = buildClientSafeContext(
			payload,
			settings.max_auto_price_spread_ratio,
		);
		return measurePreparation(id, async () => {
			const scope = await extractScope(context);
			if (forbidden(JSON.stringify(scope), payload)) throw Error(blocked);
			const matches = await matchPhotos(scope, payload.fbGroupId, 2);
			const recent = matches.length
				? await sql`select generated_text from tasks where status='DONE' and task_type='CHILD_COMMENT_WITH_PHOTO' order by created_at desc limit 50`
				: [];
			const drafts: { draft: Draft; resolved: string; match?: Match }[] = [];
			async function add(type: Draft["type"], match?: Match) {
				if (match && forbidden(match.visibleDetail, payload))
					throw Error(blocked);
				const draft = await generateDraft({
					type,
					context,
					visibleDetail: match?.visibleDetail,
					recentComments: recent.map((r) => r.generated_text),
				});
				drafts.push({
					draft,
					resolved: resolve(
						draft,
						payload,
						settings.max_auto_price_spread_ratio,
					),
					match,
				});
			}
			await add("BIZ_COMMENT");
			if (payload.estimatedPriceMin && payload.estimatedPriceMax)
				await add("BIZ_DM");
			for (const match of matches) await add("CHILD_COMMENT", match);
			return mutate(
				id,
				input.revision,
				actor,
				"OFFER_GENERATED",
				async (tx) => {
					await verifyPhotos(
						tx,
						matches.map((m) => m.photoId),
						payload.fbGroupId,
						scope.mandatoryConstraints,
					);
					await tx`delete from tasks where lead_id=${id} and status='PENDING_APPROVAL'`;
					await tx`update leads set payload=${JSON.stringify(payload)}::jsonb,offer_scope=${JSON.stringify(scope)}::jsonb,offer_mode=${mode()} where id=${id}`;
					for (const { draft, resolved, match } of drafts) {
						await tx`insert into tasks(lead_id,task_type,generated_text,resolved_text,selected_photo_id,match_confidence,match_rationale,target_sub_scope,visible_detail)
 values(${id},${match ? "CHILD_COMMENT_WITH_PHOTO" : draft.type},${draft.text},${resolved},${match?.photoId ?? null},${match?.confidence ?? null},${match?.rationale ?? null},${match?.targetScope ?? null},${match?.visibleDetail ?? null})`;
					}
				},
			);
		});
	});
}
export async function editTask(
	taskId: string,
	input: { revision: number; text?: string; photoId?: string },
	actor: Actor,
) {
	const [row] = await sql`select lead_id from tasks where id=${taskId}`;
	if (!row) throw conflict();
	const id: string = row.lead_id;
	return audit(id, actor, async () => {
		if (input.text !== undefined) {
			const [snapshot] =
				await sql`select t.task_type,l.payload,l.revision,l.status from tasks t join leads l on l.id=t.lead_id where t.id=${taskId}`;
			if (
				!snapshot ||
				snapshot.revision !== input.revision ||
				snapshot.status !== "AWAITING_APPROVAL"
			)
				throw conflict();
			if (snapshot.task_type === "CHILD_COMMENT_WITH_PHOTO") {
				// Validate before passing an edited comment to an external embedding model.
				resolve(
					{ type: "CHILD_COMMENT", text: input.text.trim() },
					snapshot.payload,
					2,
				);
				const history =
					await sql`select generated_text from tasks where status='DONE' and task_type='CHILD_COMMENT_WITH_PHOTO' order by created_at desc limit 50`;
				await assertDistinct(
					input.text,
					history.map((r) => r.generated_text),
				);
			}
		}
		return mutate(
			id,
			input.revision,
			actor,
			"OFFER_EDITED",
			async (tx, lead) => {
				const { tasks } = await view(tx, lead);
				const task = tasks.find((t) => t.id === taskId);
				if (!task || lead.offer_mode !== mode()) throw conflict();
				if (input.text !== undefined) task.text = input.text.trim();
				if (input.photoId && input.photoId !== task.photoId) {
					if (task.type !== "CHILD_COMMENT")
						throw new OfferError(
							422,
							"Zdjęcie wymaga komentarza współpracownika.",
						);
					task.photoId = input.photoId;
					task.confidence = null;
					const [photo] =
						await tx`select p.detected_features,s.category from project_photos p join studio_projects s on p.project_id=s.id where p.id=${task.photoId} for share of s,p`;
					task.visibleDetail =
						photo &&
						[...photo.detected_features, photo.category].find((tag) =>
							task.text.toLowerCase().includes(tag.toLowerCase()),
						);
					task.rationale = "Wybór ręczny. Sprawdź zgodność szczegółu z opisem.";
					await verifyPhotos(
						tx,
						tasks.flatMap((t) => (t.photoId ? [t.photoId] : [])),
						lead.payload.fbGroupId,
						lead.offer_scope?.mandatoryConstraints ?? [],
					);
				}
				const [settings] =
					await tx`select max_auto_price_spread_ratio from brand_settings where id=1 for share`;
				if (
					task.type === "CHILD_COMMENT" &&
					(!task.visibleDetail ||
						!task.text.toLowerCase().includes(task.visibleDetail.toLowerCase()))
				)
					throw new OfferError(
						422,
						"Uwzględnij w treści widoczny detal zdjęcia lub tag nowej realizacji.",
					);
				const resolved = resolve(
					task,
					lead.payload,
					settings.max_auto_price_spread_ratio,
				);
				await tx`update tasks set generated_text=${task.text},resolved_text=${resolved},selected_photo_id=${task.photoId},match_confidence=${task.confidence},match_rationale=${task.rationale},visible_detail=${task.visibleDetail} where id=${taskId}`;
			},
		);
	});
}

export function approve(id: string, revision: number, actor: Actor) {
	return audit(id, actor, () =>
		mutate(id, revision, actor, "OFFER_APPROVED", async (tx, lead) => {
			const [settings] =
				await tx`select global_kill_switch,max_auto_price_spread_ratio from brand_settings where id=1 for share`;
			if (settings.global_kill_switch)
				throw new OfferError(409, "Wyłącznik globalny jest aktywny.");
			const { tasks } = await view(tx, lead);
			if (
				!tasks.some((t) => t.type === "BIZ_DM") ||
				!tasks.some((t) => t.type === "BIZ_COMMENT")
			)
				throw new OfferError(
					422,
					"Uzupełnij wycenę i wygeneruj komplet materiałów.",
				);
			if (lead.offer_mode !== mode()) throw conflict();
			for (const task of tasks)
				if (
					resolve(task, lead.payload, settings.max_auto_price_spread_ratio) !==
					task.resolvedText
				)
					throw conflict();
			await verifyPhotos(
				tx,
				tasks.flatMap((t) => (t.photoId ? [t.photoId] : [])),
				lead.payload.fbGroupId,
				lead.offer_scope?.mandatoryConstraints ?? [],
			);
			await tx`insert into tasks(lead_id,task_type,status) values(${id},'BIZ_READ_POST','QUEUED')`;
			await tx`update tasks set status='QUEUED' where lead_id=${id} and status='PENDING_APPROVAL'`;
			await tx`update leads set status='QUEUED',decision_reason=null where id=${id}`;
		}),
	);
}
