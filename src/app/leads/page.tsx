"use client";
import { DateTime } from "luxon";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useRef, useState } from "react";
import {
	Badge,
	type LeadRow,
	localDate,
	request,
	statuses,
	useLeadData,
} from "./common";

function AddLead() {
	const ref = useRef<HTMLDialogElement>(null);
	const router = useRouter();
	const dateRef = useRef<HTMLInputElement>(null);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	async function save(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const values = Object.fromEntries(new FormData(e.currentTarget));
		setBusy(true);
		setError("");
		try {
			const postPublishedAt = DateTime.fromISO(String(values.postPublishedAt), {
				zone: "Europe/Warsaw",
			})
				.toUTC()
				.toISO();
			const { id } = await request<{ id: string }>("", {
				...values,
				postPublishedAt,
			});
			router.push(`/leads/${id}`);
		} catch (err) {
			setError((err as Error).message);
			setBusy(false);
		}
	}
	return (
		<>
			<button
				type="button"
				onClick={() => {
					if (dateRef.current && !dateRef.current.value)
						dateRef.current.value = DateTime.now()
							.setZone("Europe/Warsaw")
							.toFormat("yyyy-MM-dd'T'HH:mm");
					ref.current?.showModal();
				}}
			>
				<span aria-hidden="true">＋ </span>Dodaj lead
			</button>
			<dialog ref={ref} aria-labelledby="create-title">
				<form onSubmit={save} className="stack">
					<h2 id="create-title">Nowy lead</h2>
					<label>
						Adres posta
						<input
							type="url"
							name="postUrl"
							placeholder="https://www.facebook.com/groups/…"
							required
						/>
					</label>
					<label>
						Tytuł zapytania
						<input name="jobTitle" required />
					</label>
					<label>
						Opis zapytania
						<textarea name="jobDescriptionClean" rows={3} required />
					</label>
					<label>
						Klasa
						<select name="leadTier">
							<option>Pewny lead</option>
							<option>Potencjalny lead</option>
						</select>
					</label>
					<label>
						Data posta (Warszawa)
						<input
							name="postPublishedAt"
							type="datetime-local"
							required
							ref={dateRef}
						/>
					</label>
					{error && <p role="alert">{error}</p>}
					<div className="row">
						<button
							type="button"
							className="plain"
							onClick={() => ref.current?.close()}
						>
							Anuluj
						</button>
						<button type="submit" disabled={busy}>
							Zapisz lead
						</button>
					</div>
				</form>
			</dialog>
		</>
	);
}

const defaults = {
	search: "",
	status: "",
	tier: "",
	group: "",
	confidence: "",
	min: "",
	max: "",
	duplicate: "",
};
export default function Leads() {
	const { data: leads = [], error, refresh } = useLeadData<LeadRow[]>("");
	const [filters, setFilters] = useState(defaults);
	function field(key: keyof typeof defaults) {
		return {
			value: filters[key],
			onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
				setFilters({ ...filters, [key]: e.target.value }),
		};
	}
	const filtered = leads.filter(
		(l) =>
			[l.jobTitle, l.location]
				.join(" ")
				.toLowerCase()
				.includes(filters.search.toLowerCase().trim()) &&
			(!filters.status || l.status === filters.status) &&
			(!filters.tier || l.leadTier === filters.tier) &&
			(!filters.group || l.fbGroupId === filters.group) &&
			(!filters.confidence || l.productionConfidence === filters.confidence) &&
			(!filters.min ||
				(l.distanceKm != null && l.distanceKm >= Number(filters.min))) &&
			(!filters.max ||
				(l.distanceKm != null && l.distanceKm <= Number(filters.max))) &&
			(!filters.duplicate || String(l.duplicateWarning) === filters.duplicate),
	);
	return (
		<>
			<div className="row">
				<div>
					<small>Panel zapytań</small>
					<h1>Leady</h1>
				</div>
				<AddLead />
			</div>
			<div className="stats">
				{[
					["", "Wszystkie"],
					["AWAITING_APPROVAL", "Do oceny"],
					["SKIPPED", "Pominięte"],
				].map(([status, label]) => (
					<button
						type="button"
						key={label}
						aria-pressed={filters.status === status}
						onClick={() => setFilters({ ...filters, status })}
					>
						{label}{" "}
						<strong>
							{leads.filter((l) => !status || l.status === status).length}
						</strong>
					</button>
				))}
			</div>
			<section className="card">
				<div className="filters">
					<input
						aria-label="Wyszukaj"
						type="search"
						placeholder="Szukaj po tytule lub lokalizacji"
						{...field("search")}
					/>
					<select aria-label="Status" {...field("status")}>
						<option value="">Każdy status</option>
						{Object.entries(statuses).map(([v, label]) => (
							<option key={v} value={v}>
								{label}
							</option>
						))}
					</select>
					<button
						type="button"
						className="plain"
						onClick={() => {
							setFilters(defaults);
							refresh();
						}}
					>
						Wyczyść i odśwież
					</button>
				</div>
				<details>
					<summary>Więcej filtrów</summary>
					<div className="filters">
						<label>
							Klasa
							<select {...field("tier")}>
								<option value="">Wszystkie</option>
								{Array.from(new Set(leads.map((l) => l.leadTier))).map(
									(t) => t && <option key={t}>{t}</option>,
								)}
							</select>
						</label>
						<label>
							Grupa
							<select {...field("group")}>
								<option value="">Wszystkie</option>
								{Array.from(
									new Map(leads.map((l) => [l.fbGroupId, l.groupName])),
								).map(([id, name]) => (
									<option value={id} key={id}>
										{name || id}
									</option>
								))}
							</select>
						</label>
						<label>
							Pewność kalkulacji
							<select {...field("confidence")}>
								<option value="">Każda</option>
								<option>niska</option>
								<option value="srednia">średnia</option>
								<option>wysoka</option>
							</select>
						</label>
						<label>
							Odległość od (km)
							<input type="number" min="0" {...field("min")} />
						</label>
						<label>
							Do (km)
							<input type="number" min="0" {...field("max")} />
						</label>
						<label>
							Ostrzeżenie o duplikacie
							<select {...field("duplicate")}>
								<option value="">Wszystkie</option>
								<option value="true">Tak</option>
								<option value="false">Nie</option>
							</select>
						</label>
					</div>
				</details>
				{error ? (
					<p role="alert">{error}</p>
				) : (
					<table>
						<thead>
							<tr>
								<th>Zapytanie</th>
								<th>Lokalizacja</th>
								<th>Data posta</th>
								<th>Status</th>
							</tr>
						</thead>
						<tbody>
							{filtered.map((l) => (
								<tr key={l.id}>
									<td>
										<Link href={`/leads/${l.id}`}>{l.jobTitle}</Link>
										<div>
											{l.leadTier}
											{l.duplicateWarning ? " · Możliwy duplikat" : ""}
										</div>
									</td>
									<td>
										{l.location || "—"}
										{l.distanceKm != null && ` · ${l.distanceKm} km`}
									</td>
									<td>{localDate(l.postPublishedAt)}</td>
									<td>
										<Badge status={l.status} />
									</td>
								</tr>
							))}
						</tbody>
					</table>
				)}
				{!error && !filtered.length && (
					<div className="empty">
						{leads.length
							? "Brak wyników. Zmień filtry."
							: "Brak zapytań. Dodaj lead ręcznie lub poczekaj na alert z Discorda."}
					</div>
				)}
			</section>
		</>
	);
}
