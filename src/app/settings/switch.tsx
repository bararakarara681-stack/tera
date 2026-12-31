"use client";
import { useState } from "react";
export default function Switch({ initial }: { initial: boolean }) {
	const [stopped, setStopped] = useState(initial);
	const [busy, setBusy] = useState(false);
	const [failed, setFailed] = useState(false);
	async function toggle() {
		setBusy(true);
		setFailed(false);
		try {
			const response = await fetch("/api/system/kill-switch", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ global_kill_switch: !stopped }),
			});
			if (!response.ok) throw new Error();
			setStopped((await response.json()).global_kill_switch);
		} catch {
			setFailed(true);
		} finally {
			setBusy(false);
		}
	}
	return (
		<>
			<p role="status">
				{failed
					? "Nie udało się potwierdzić stanu. Odśwież stronę."
					: stopped
						? "Kolejka wstrzymana"
						: "Kolejka odblokowana"}
			</p>
			<button type="button" disabled={busy || failed} onClick={toggle}>
				{stopped ? "Wznów kolejkę" : "Wstrzymaj kolejkę"}
			</button>
		</>
	);
}
