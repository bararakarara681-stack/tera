"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Profile } from "../../../shared/accounts";
export default function Editor({ account: a }: { account: Profile }) {
	const router = useRouter();
	const [stage, setStage] = useState(a.stage);
	const [message, setMessage] = useState("");
	const [busy, setBusy] = useState(false);
	const biz = a.role === "BIZ",
		high = stage === 2;
	async function save(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const form = new FormData(e.currentTarget);
		setBusy(true);
		try {
			const response = await fetch("/api/accounts/" + a.code, {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					revision: a.revision,
					stage,
					status: form.get("status"),
					participating: form.has("participating"),
					reviewed: form.has("reviewed"),
					comment_limit: Number(form.get("comments")),
					dm_limit: Number(form.get("dm")),
				}),
			});
			if (response.ok) {
				router.refresh();
				setMessage("Zapisano.");
			} else
				setMessage(
					response.status === 409
						? "Stan konta się zmienił. Odśwież stronę."
						: "Sprawdź limity, udział i potwierdzenie interwencji.",
				);
		} catch {
			setMessage("Błąd połączenia.");
		} finally {
			setBusy(false);
		}
	}
	return (
		<form onSubmit={save} className="card stack" aria-label={a.code}>
			<div className="row">
				<h2>{a.code}</h2>
				<strong role={a.status === "NEEDS_HUMAN" ? "alert" : undefined}>
					{a.status}
				</strong>
			</div>
			<div>
				Komentarze {a.comments}/{a.comment_limit}
				{biz && ` · DM ${a.messages}/${a.dm_limit}`} · Oczekuje {a.pending}
				<br />
				Najbliższy termin:{" "}
				{a.next_at
					? new Date(a.next_at).toLocaleString("pl-PL", {
							timeZone: "Europe/Warsaw",
						})
					: "—"}
			</div>
			<label>
				Stan
				<select name="status" defaultValue={a.status}>
					<option value="ACTIVE">Aktywne</option>
					<option value="DISABLED">Wyłączone</option>
					<option value="NEEDS_HUMAN">Wymaga interwencji</option>
				</select>
			</label>
			<label>
				Etap
				<select
					value={stage}
					onChange={(e) => setStage(Number(e.target.value))}
				>
					{[0, 1, 2].map((n) => (
						<option key={n}>{n}</option>
					))}
				</select>
			</label>
			<div>
				{high ? "08:00–21:30 · odstęp 48 h" : "08:30–20:30 · odstęp 72 h"}
			</div>
			<label>
				Limit komentarzy
				<input
					type="number"
					name="comments"
					min={0}
					max={biz ? (high ? 12 : 5) : high ? 4 : 2}
					required
					defaultValue={a.comment_limit}
				/>
			</label>
			{biz && (
				<label>
					Limit DM
					<input
						name="dm"
						type="number"
						min={0}
						max={high ? 8 : 3}
						required
						defaultValue={a.dm_limit}
					/>
				</label>
			)}
			<label className="row">
				<input
					type="checkbox"
					name="participating"
					defaultChecked={a.participating}
				/>
				Potwierdzam uprawnienia i jawny udział
			</label>
			{a.status === "NEEDS_HUMAN" && (
				<label className="row">
					<input type="checkbox" name="reviewed" />
					Sprawdzono konto po interwencji
				</label>
			)}
			<button type="submit" disabled={busy}>
				Zapisz ustawienia
			</button>
			{message && <span role="status">{message}</span>}
		</form>
	);
}
