"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

type Task = {
	id: string;
	type: string;
	text: string;
	resolvedText: string;
	photoId: string | null;
	confidence: number | null;
	rationale: string | null;
};
type Offer = {
	revision: number;
	estimatedPriceMin: number | null;
	estimatedPriceMax: number | null;
	status: string;
	mode: "online" | "offline" | null;
	tasks: Task[];
	scope?: {
		subScopes: string[];
		mandatoryConstraints: string[];
		missingInfo: string[];
		timelineHint: string | null;
	} | null;
};
type Project = {
	id: string;
	name: string;
	approvedForSharing: boolean;
	photos: {
		id: string;
		indexedAt: string | null;
		detectedFeatures: string[];
	}[];
};

class Conflict extends Error {}
async function fetchJSON<T>(
	path: string,
	method = "GET",
	body?: unknown,
): Promise<T> {
	const response = await fetch(path, {
		method,
		cache: "no-store",
		headers: body ? { "Content-Type": "application/json" } : {},
		body: JSON.stringify(body),
	});
	if (response.status === 401) window.location.replace("/login");
	const data = await response.json();
	if (response.status === 409) throw new Conflict(data.error);
	if (!response.ok)
		throw new Error(data.error || "Nie udało się wykonać operacji.");
	return data;
}

const taskName: Record<string, string> = {
	BIZ_COMMENT: "Komentarz firmowy",
	BIZ_DM: "Wiadomość prywatna",
	CHILD_COMMENT: "Komentarz współpracownika",
	CHILD_COMMENT_WITH_PHOTO: "Komentarz współpracownika",
};

function Draft({
	task,
	projects,
	locked,
	save,
	setDirty,
}: {
	task: Task;
	projects: Project[];
	locked: boolean;
	save: (changes: Partial<Task>) => void;
	setDirty: (dirty: boolean) => void;
}) {
	const [text, setText] = useState(task.text);
	const [photoId, setPhotoId] = useState(task.photoId);
	const changed = text !== task.text || photoId !== task.photoId;
	const name = taskName[task.type] ?? task.type;
	return (
		<div
			className="stack"
			style={{ borderTop: "1px solid var(--line)", paddingTop: 20 }}
		>
			<label>
				{name}
				<textarea
					value={text}
					rows={4}
					disabled={locked}
					onChange={(event) => {
						setText(event.target.value);
						setDirty(
							event.target.value !== task.text || photoId !== task.photoId,
						);
					}}
				/>
			</label>
			{photoId && (
				<div className="filters">
					<a href={`/api/photos/${photoId}`} target="_blank" rel="noreferrer">
						<Image
							unoptimized
							src={`/api/photos/${photoId}`}
							alt="Wybrana realizacja"
							width="146"
							height="100"
							style={{ objectFit: "cover", borderRadius: 8 }}
						/>
					</a>
					<label>
						Zdjęcie z portfolio
						<select
							value={photoId}
							disabled={locked}
							onChange={(e) => {
								setPhotoId(e.target.value);
								setDirty(e.target.value !== task.photoId || text !== task.text);
							}}
						>
							{projects
								.filter((p) => p.approvedForSharing)
								.flatMap((p) =>
									p.photos
										.filter((photo) => photo.indexedAt)
										.map((photo, index) => (
											<option key={photo.id} value={photo.id}>
												{p.name} · {index + 1}{" "}
												{photo.detectedFeatures.join(", ")}
											</option>
										)),
								)}
						</select>
					</label>
				</div>
			)}
			{photoId && photoId === task.photoId && (
				<div>
					{task.confidence != null && (
						<strong>Dopasowanie {Math.round(task.confidence * 100)}% · </strong>
					)}
					{task.rationale}
				</div>
			)}
			{changed ? (
				<div className="row">
					<button
						className="plain"
						type="button"
						disabled={locked}
						onClick={() => {
							setText(task.text);
							setPhotoId(task.photoId);
							setDirty(false);
						}}
					>
						Cofnij
					</button>
					<button
						type="button"
						disabled={locked || !text.trim()}
						onClick={() =>
							save({
								...(text !== task.text ? { text } : {}),
								...(photoId !== task.photoId ? { photoId } : {}),
							})
						}
					>
						Zapisz zmiany
					</button>
				</div>
			) : (
				<div>
					<small>Podgląd po podstawieniu danych</small>
					<div style={{ whiteSpace: "pre-wrap" }}>{task.resolvedText}</div>
				</div>
			)}
		</div>
	);
}

export default function OfferEditor({
	id,
	onChange,
}: {
	id: string;
	onChange?: () => void;
}) {
	const base = `/api/leads/${id}`;
	const [offer, setOffer] = useState<Offer>();
	const [projects, setProjects] = useState<Project[]>([]);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [dirty, setDirty] = useState("");
	const [min, setMin] = useState("");
	const [max, setMax] = useState("");
	useEffect(() => {
		let current = true;
		fetchJSON<Offer>(`${base}/offer`)
			.then((data) => {
				if (current) setOffer(data);
			})
			.catch(() => {
				if (current) setError("Nie udało się wczytać oferty.");
			});
		return () => {
			current = false;
		};
	}, [base]);
	const hasPhotos = offer?.tasks.some((t) => t.photoId);
	useEffect(() => {
		if (!hasPhotos) return;
		fetchJSON<Project[]>("/api/projects")
			.then(setProjects)
			.catch(() =>
				setError("Nie udało się wczytać portfolio. Odśwież stronę."),
			);
	}, [hasPhotos]);
	if (!offer)
		return error ? <p role="alert">{error}</p> : <p>Wczytywanie szkiców…</p>;
	const { revision, status, tasks, estimatedPriceMin, estimatedPriceMax } =
		offer;
	const queued = status === "QUEUED";
	const hasPrice = !!estimatedPriceMin && !!estimatedPriceMax;
	const pendingPrice = !!(min || max);
	async function mutate(path: string, method: string, body: object = {}) {
		setBusy(true);
		setError("");
		try {
			const result = await fetchJSON<Offer>(path, method, {
				...body,
				revision,
			});
			setOffer(result);
			setDirty("");
			setMin("");
			setMax("");
			onChange?.();
		} catch (err) {
			if (err instanceof Conflict) {
				try {
					const updated = await fetchJSON<Offer>(`${base}/offer`);
					setOffer(updated);
					setDirty("");
					setMin("");
					setMax("");
					setError(
						updated.revision === revision
							? err.message
							: "Oferta się zmieniła. Sprawdź najnowszą wersję przed zatwierdzeniem.",
					);
					onChange?.();
				} catch {
					setError("Odśwież stronę, aby sprawdzić aktualną wersję.");
				}
			} else
				setError(
					err instanceof Error ? err.message : "Nie udało się zapisać oferty.",
				);
		} finally {
			setBusy(false);
		}
	}
	return (
		<section
			className="card stack"
			style={{ marginBottom: 24 }}
			aria-busy={busy}
		>
			<div className="row">
				<h2>{queued ? "Oferta zatwierdzona" : "Szkice oferty"}</h2>
				<span className="badge">Wersja {revision}</span>
			</div>
			<div>
				Aktualna wycena klienta ·{" "}
				<strong>
					{hasPrice
						? `${estimatedPriceMin.toLocaleString("pl-PL")}–${estimatedPriceMax.toLocaleString("pl-PL")} zł`
						: "Brak wyceny"}
				</strong>
			</div>
			{offer.scope && (
				<div>
					<div>
						<strong>Zakres</strong> · {offer.scope.subScopes.join(", ")}
					</div>
					{offer.scope.mandatoryConstraints.length > 0 && (
						<div>
							<strong>Wymagane cechy</strong> ·{" "}
							{offer.scope.mandatoryConstraints.join(", ")}
						</div>
					)}
					{offer.scope.missingInfo.length > 0 && (
						<div>
							<strong>Do ustalenia</strong> ·{" "}
							{offer.scope.missingInfo.join(", ")}
						</div>
					)}
					{offer.scope.timelineHint && (
						<div>
							<strong>Termin</strong> · {offer.scope.timelineHint}
						</div>
					)}
				</div>
			)}
			{offer.mode === "offline" && (
				<div>Tryb lokalny · szkice z szablonów, bez wywołań AI.</div>
			)}
			{!queued && (
				<>
					{!hasPrice && (
						<div className="filters">
							<label>
								Wycena od (zł)
								<input
									type="number"
									max="2147483647"
									min="1"
									value={min}
									disabled={!!dirty || busy}
									onChange={(e) => setMin(e.target.value)}
								/>
							</label>
							<label>
								Wycena do (zł)
								<input
									type="number"
									max="2147483647"
									min="1"
									value={max}
									disabled={!!dirty || busy}
									onChange={(e) => setMax(e.target.value)}
								/>
							</label>
						</div>
					)}
					<div className="row">
						<span>
							{!hasPrice
								? "Bez wyceny można przygotować tylko komentarz."
								: tasks.length
									? "Ponowne generowanie zastąpi zapisane szkice."
									: "Sprawdź kwotę przed przygotowaniem szkiców."}
						</span>
						<button
							type="button"
							disabled={
								!!dirty ||
								busy ||
								(pendingPrice &&
									!(Number(min) > 0 && Number(max) >= Number(min)))
							}
							onClick={() =>
								mutate(
									`${base}/regenerate`,
									"POST",
									pendingPrice
										? {
												estimatedPriceMin: Number(min),
												estimatedPriceMax: Number(max),
											}
										: {},
								)
							}
						>
							{tasks.length ? "Wygeneruj ponownie" : "Przygotuj szkice"}
						</button>
					</div>
				</>
			)}
			{tasks
				.filter((t) => t.type !== "BIZ_READ_POST")
				.map((task) => (
					<Draft
						key={`${revision}-${task.id}`}
						task={task}
						projects={projects}
						locked={
							busy || queued || pendingPrice || (!!dirty && dirty !== task.id)
						}
						setDirty={(value) => setDirty(value ? task.id : "")}
						save={(changes) =>
							mutate(`/api/tasks/${task.id}`, "PATCH", changes)
						}
					/>
				))}
			{error && <p role="alert">{error}</p>}
			{busy && <div role="status">Przetwarzanie…</div>}
			{!queued && tasks.length > 0 && (
				<div className="row">
					<span>
						Zatwierdzenie zapisze zadania w kolejce. Wysyłka jest wyłączona.
					</span>
					<button
						type="button"
						disabled={
							busy ||
							!!dirty ||
							!hasPrice ||
							!tasks.some((t) => t.type === "BIZ_DM")
						}
						onClick={() => mutate(`${base}/approve`, "POST")}
					>
						Zatwierdź ofertę
					</button>
				</div>
			)}
		</section>
	);
}
