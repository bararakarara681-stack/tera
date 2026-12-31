"use client";
import OfferEditor from "../OfferEditor";
import Link from "next/link";
import { type FormEvent, use, useState } from "react";
import { Badge, type Lead, localDate, request, useLeadData } from "../common";

export default function Detail({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = use(params);
	const path = `/${encodeURIComponent(id)}`;
	const { data: lead, error, refresh } = useLeadData<Lead>(path);
	const [skipError, setError] = useState("");
	const [busy, setBusy] = useState(false);
	async function skip(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const reason = String(new FormData(e.currentTarget).get("reason")).trim();
		if (!reason) {
			setError("Podaj powód pominięcia.");
			return;
		}
		setBusy(true);
		setError("");
		try {
			await request(`${path}/skip`, { reason });
			refresh();
		} catch (err) {
			setError((err as Error).message);
			setBusy(false);
		}
	}
	return (
		<>
			<Link href="/leads" className="back">
				<span aria-hidden="true">← </span>Wszystkie leady
			</Link>
			{error ? (
				<p role="alert">{error}</p>
			) : lead ? (
				<>
					<div className="row">
						<h1>{lead.jobTitle}</h1>
						<Badge status={lead.status} />
					</div>
					<p>
						{localDate(lead.postPublishedAt)} ·{" "}
						{lead.location || "Brak lokalizacji"}
					</p>
					<div className="zones">
						<section className="card offer">
							<small>Zakres i wycena</small>
							<h2>Oferta dla klienta</h2>
							<p>Podgląd roboczy. Wymaga sprawdzenia przez studio.</p>
							<dl>
								<dt>Wstępna wycena dla klienta</dt>
								<dd>
									<strong>
										{lead.estimatedPriceMin && lead.estimatedPriceMax
											? [lead.estimatedPriceMin, lead.estimatedPriceMax]
													.map((n) => n.toLocaleString("pl-PL"))
													.join("–") + " zł"
											: "Brak wyceny"}
									</strong>
								</dd>
							</dl>
						</section>
						<section className="card internal">
							<small>Tylko dla studia</small>
							<h2>Dane wewnętrzne</h2>
							<p>{lead.jobDescriptionClean}</p>
							{lead.jobSummary && <p>{lead.jobSummary}</p>}

							{lead.duplicateWarning && (
								<p>
									Możliwy duplikat{" "}
									{lead.possibleDuplicateOfLeadId && (
										<Link href={`/leads/${lead.possibleDuplicateOfLeadId}`}>
											Porównaj zgłoszenie
										</Link>
									)}
								</p>
							)}
							<dl>
								<dt>Rodzaj mebli</dt>
								<dd>{lead.furnitureType || "Nie określono"}</dd>
								<dt>Brakujące informacje</dt>
								<dd>{lead.missingDetailsNote || "—"}</dd>
								<dt>Klasa</dt>
								<dd>{lead.leadTier || "—"}</dd>
								<dt>Koszt produkcji</dt>
								<dd>{lead.productionCostRaw || "—"}</dd>
								<dt>Składniki kosztu</dt>
								<dd>{lead.costBreakdownRaw || "—"}</dd>
								<dt>Pewność kalkulacji</dt>
								<dd>
									{lead.productionConfidence === "srednia"
										? "średnia"
										: lead.productionConfidence || "—"}
								</dd>
								<dt>Odległość</dt>
								<dd>
									{lead.distanceKm == null ? "—" : `${lead.distanceKm} km`}{" "}
									{lead.distanceOrigin}
								</dd>
								<dt>Komentarze</dt>
								<dd>{lead.initialCommentsCount ?? "—"}</dd>
								<dt>Źródło</dt>
								<dd>
									<a
										href={lead.canonicalPostUrl}
										target="_blank"
										rel="noreferrer"
									>
										{lead.groupName || "Oryginalny post"} ↗
									</a>
								</dd>
								{lead.decisionReason && (
									<>
										<dt>Powód decyzji</dt>
										<dd>{lead.decisionReason}</dd>
									</>
								)}
							</dl>
							{lead.rawEmbedJson && (
								<details>
									<summary>Dane źródłowe</summary>
									<pre>{JSON.stringify(lead.rawEmbedJson, null, 2)}</pre>
								</details>
							)}
						</section>
					</div>
					{["AWAITING_APPROVAL", "QUEUED"].includes(lead.status) && (
						<OfferEditor id={id} onChange={refresh} />
					)}
					{["NEW", "AWAITING_APPROVAL"].includes(lead.status) && (
						<form className="card filters" onSubmit={skip}>
							<label>
								Powód pominięcia
								<input name="reason" required />
							</label>
							<button type="submit" disabled={busy}>
								Pomiń lead
							</button>
							{skipError && <p role="alert">{skipError}</p>}
						</form>
					)}
				</>
			) : (
				<p>Wczytywanie…</p>
			)}
		</>
	);
}
