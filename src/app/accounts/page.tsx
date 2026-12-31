import { requireRole } from "@/auth";
import { profiles } from "../../../shared/accounts";
import Editor from "./editor";
import { sql } from "../../../shared/db";
export default async function Accounts() {
	await requireRole(["ADMIN"]);
	const rows = await profiles();
	const [{ partial }] =
		await sql`select count(*) as partial from simulation_outcomes where status='PARTIAL_DONE'`;
	const upcoming =
		await sql`select v.id,v.lead_id,v.task_type,t.account_code,t.scheduled_for from ready_simulations v join tasks t on v.id=t.id order by t.scheduled_for nulls last,v.created_at limit 30`;
	return (
		<>
			<small>Symulacje · Europe/Warsaw</small>
			<h1>Konta i harmonogram</h1>
			<p>
				Wyniki częściowe: {partial}. Liczniki dotyczą dzisiejszych prób. Limit 0
				blokuje dany rodzaj operacji.
			</p>
			<div className="zones">
				{rows.map((row) => (
					<Editor key={row.code + row.revision} account={row} />
				))}
			</div>
			<h2>Najbliższe zadania</h2>
			{upcoming.length === 0 ? (
				<p>Brak zadań gotowych do zaplanowania.</p>
			) : (
				<table>
					<thead>
						<tr>
							<th>Termin w Warszawie</th>
							<th>Konto</th>
							<th>Operacja</th>
							<th>Lead</th>
						</tr>
					</thead>
					<tbody>
						{upcoming.map((row) => (
							<tr key={row.id}>
								<td>
									{row.scheduled_for
										? new Date(row.scheduled_for).toLocaleString("pl-PL", {
												timeZone: "Europe/Warsaw",
											})
										: "Bez terminu"}
								</td>
								<td>{row.account_code ?? "Nieprzypisane"}</td>
								<td>{row.task_type}</td>
								<td>
									<a href={`/leads/${row.lead_id}`}>Otwórz</a>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</>
	);
}
