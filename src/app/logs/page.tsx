import { requireRole } from "@/auth";
import { sql } from "../../../shared/db";
import { z } from "zod";
import { artifacts, inspectArtifact } from "../../../shared/artifacts";
const levels = ["INFO", "WARN", "ERROR", "SECURITY"] as const;

async function Evidence({ id }: { id: string }) {
	if (!id) return "—";
	const files = await Promise.all(
		artifacts.map(async (spec) => {
			const path = [spec.folder, id, spec.name];
			const item = await inspectArtifact(path);
			return item && !item.expired ? (
				<a key={spec.name} href={`/api/artifacts/${path.join("/")}`}>
					{spec.label}{" "}
				</a>
			) : null;
		}),
	);
	return files.some(Boolean) ? files : "—";
}

export default async function Logs({
	searchParams,
}: {
	searchParams: Promise<{ lead?: string; level?: string }>;
}) {
	await requireRole(["ADMIN", "OPERATOR"]);
	const query = await searchParams;
	const lead = z.uuid().safeParse(query.lead).data;
	const level = z.enum(levels).safeParse(query.level).data;
	const invalid = (query.lead && !lead) || (query.level && !level);
	const rows = invalid
		? []
		: await sql`select id,created_at,level,event_code,lead_id,user_id,metadata_json->>'taskId' as task_id from audit_logs where true
${lead ? sql`and lead_id=${lead}::uuid` : sql``}
${level ? sql`and level=${level}` : sql``}
order by id desc limit 100`;
	return (
		<>
			<small>Ostatnie 100 zdarzeń · czas polski</small>
			<h1>Dziennik</h1>
			<form className="filters">
				<label>
					Poziom{" "}
					<select name="level" defaultValue={level ?? ""}>
						<option value="">Wszystkie</option>
						{levels.map((l) => (
							<option key={l}>{l}</option>
						))}
					</select>
				</label>
				<label>
					Identyfikator leada{" "}
					<input name="lead" defaultValue={lead} placeholder="UUID" />
				</label>
				<button type="submit">Filtruj</button>
				<a href="/logs">Wyczyść</a>
			</form>
			{invalid && (
				<p role="alert">Sprawdź poziom zdarzenia i identyfikator leada.</p>
			)}
			{rows.length === 0 ? (
				<p>Brak zdarzeń.</p>
			) : (
				<table>
					<thead>
						<tr>
							<th>Czas</th>
							<th>Poziom</th>
							<th>Zdarzenie</th>
							<th>Identyfikator użytkownika</th>
							<th>Lead</th>
							<th>Dowody</th>
						</tr>
					</thead>
					<tbody>
						{rows.map((row) => (
							<tr key={row.id}>
								<td>
									{row.created_at.toLocaleString("pl-PL", {
										timeZone: "Europe/Warsaw",
									})}
								</td>
								<td>{row.level}</td>
								<td>{row.event_code}</td>
								<td>{row.user_id ?? "System"}</td>
								<td>
									{row.lead_id ? (
										<a href={`/leads/${row.lead_id}`}>Otwórz</a>
									) : (
										"—"
									)}
								</td>
								<td>
									<Evidence id={row.task_id} />
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</>
	);
}
