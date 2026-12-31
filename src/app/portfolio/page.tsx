"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import "./portfolio.css";

type Photo = {
	id: string;
	description: string | null;
	detectedFeatures: string[];
	indexedAt: string | null;
	usageCount30d: number;
};
type Project = {
	id: string;
	name: string;
	category: string;
	shortSummary: string;
	approvedForSharing: boolean;
	photos: Photo[];
};

async function request(
	path: string,
	method = "GET",
	data?: FormData | Record<string, unknown>,
) {
	const options =
		data instanceof FormData
			? { body: data }
			: data
				? {
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify(data),
					}
				: {};
	const res = await fetch(`/api/${path}`, {
		method,
		cache: "no-store",
		...options,
	});
	if (res.status === 401) window.location.replace("/login");
	const result = await res.json();
	if (!res.ok) throw new Error(result.error || "Błąd zapisu.");
	return result;
}

export default function Portfolio() {
	const [projects, setProjects] = useState<Project[]>([]);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(true);
	const [message, setMessage] = useState("");
	useEffect(() => {
		request("projects")
			.then(setProjects)
			.catch(() =>
				setError("Nie udało się odczytać portfolio. Odśwież stronę."),
			)
			.finally(() => setBusy(false));
	}, []);
	async function update(action: () => Promise<void>, success: string) {
		if (busy) return;
		setBusy(true);
		setError("");
		setMessage("");
		try {
			await action();
			setMessage(success);
		} catch (e) {
			setError(e instanceof Error ? e.message : "Błąd połączenia.");
		}
		try {
			setProjects(await request("projects"));
		} catch {
			setError("Odśwież stronę, by sprawdzić wynik operacji.");
		}
		setBusy(false);
	}
	function upload(projectId: string, files: File[]) {
		if (!files.length) return;
		void update(async () => {
			for (const file of files) {
				const form = new FormData();
				form.set("file", file);
				await request(`projects/${projectId}/photos`, "POST", form);
			}
		}, "Zapisano zdjęcia.");
	}
	return (
		<div className="stack portfolio">
			<Link href="/leads" className="back">
				← Wszystkie leady
			</Link>
			<h1>Portfolio</h1>
			<p>
				Dodaj realizację, sprawdź tagi zdjęć i zdecyduj, które materiały można
				wykorzystać w ofertach.
			</p>
			<form
				className="card filters"
				onSubmit={(event) => {
					event.preventDefault();
					const form = event.currentTarget;
					const data = Object.fromEntries(new FormData(form));
					void update(async () => {
						await request("projects", "POST", data);
						form.reset();
					}, "Dodano realizację prywatną.");
				}}
			>
				<label>
					Nazwa realizacji
					<input
						required
						maxLength={120}
						name="name"
						placeholder="Kuchnia z wyspą"
					/>
				</label>
				<label>
					Kategoria
					<input
						required
						maxLength={80}
						name="category"
						placeholder="Kuchnia"
					/>
				</label>
				<label>
					Opis (opcjonalny)
					<input name="shortSummary" maxLength={800} />
				</label>
				<button disabled={busy} type="submit">
					Dodaj realizację
				</button>
			</form>
			{(busy || message || error) && (
				<div className="card notice" role={error ? "alert" : "status"}>
					{error || (busy ? "Przetwarzanie…" : message)}
				</div>
			)}
			{!busy && !projects.length && !error && (
				<div className="empty">
					Tu pojawią się Twoje realizacje. Każda nowa realizacja jest domyślnie
					prywatna.
				</div>
			)}
			{projects.map((project) => (
				<section className="card stack" key={project.id}>
					<div className="row">
						<div>
							<small>{project.category}</small>
							<h2>{project.name}</h2>
						</div>
						<button
							type="button"
							className={project.approvedForSharing ? "plain" : ""}
							disabled={busy}
							onClick={() =>
								update(async () => {
									await request(`projects/${project.id}`, "PATCH", {
										approvedForSharing: !project.approvedForSharing,
									});
								}, "Zmieniono zgodę na publikację.")
							}
						>
							{project.approvedForSharing
								? "Wycofaj zgodę"
								: "Zezwól na publikację"}
						</button>
					</div>
					{project.shortSummary && <p>{project.shortSummary}</p>}
					<div>
						<span
							className={`badge ${project.approvedForSharing ? "NEW" : ""}`}
						>
							{project.approvedForSharing ? "Do publikacji" : "Prywatna"}
						</span>
					</div>
					<label
						className="upload"
						onDragOver={(event) => event.preventDefault()}
						onDrop={(event) => {
							event.preventDefault();
							upload(project.id, Array.from(event.dataTransfer.files));
						}}
					>
						Przeciągnij zdjęcia lub wybierz pliki
						<input
							type="file"
							multiple
							accept="image/png,image/jpeg,image/webp"
							disabled={busy}
							onChange={(event) => {
								upload(project.id, Array.from(event.target.files ?? []));
								event.target.value = "";
							}}
						/>
						JPG, PNG lub WebP do 10 MB. Przy aktywnej integracji AI zdjęcia są
						analizowane przez dostawcę modelu.
					</label>
					<div className="gallery">
						{project.photos.map((photo, i) => (
							<article className="stack" key={photo.id}>
								<Image
									src={`/api/photos/${photo.id}`}
									width={480}
									height={300}
									unoptimized
									alt={`${project.name} • zdjęcie ${i + 1}`}
								/>
								<small>
									{!photo.indexedAt
										? "Brak indeksu"
										: photo.description
											? "Analiza AI"
											: "Tagi ręczne"}{" "}
									• użycia w 30 dni: {photo.usageCount30d}
								</small>
								{photo.description && <p>{photo.description}</p>}
								<form
									className="stack"
									onSubmit={(event) => {
										event.preventDefault();
										const value = new FormData(event.currentTarget).get(
											"features",
										);
										const detectedFeatures = String(value)
											.split(",")
											.map((t) => t.trim())
											.filter(Boolean);
										void update(async () => {
											await request(`photos/${photo.id}`, "PATCH", {
												detectedFeatures,
											});
										}, "Zapisano tagi.");
									}}
								>
									<label>
										Tagi oddzielone przecinkiem
										<input
											name="features"
											key={photo.indexedAt}
											defaultValue={photo.detectedFeatures.join(", ")}
											placeholder="zaoblenia, skosy, siedzisko"
										/>
									</label>
									<div className="row">
										<button disabled={busy} type="submit">
											Zapisz tagi
										</button>
										<button
											disabled={busy}
											type="button"
											className="plain"
											onClick={() =>
												update(async () => {
													await request(`photos/${photo.id}/reindex`, "POST");
												}, "Odświeżono indeks.")
											}
										>
											Indeksuj ponownie
										</button>
									</div>
								</form>
							</article>
						))}
					</div>
				</section>
			))}
		</div>
	);
}
