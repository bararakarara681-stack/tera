import { simulationMetrics } from "../../worker/ops/metrics";

const format = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 });
function time(ms: number | null) {
	return ms === null ? "—" : format.format(ms) + " ms";
}
export default async function SimulationReport() {
	const stats = await simulationMetrics();
	return (
		<section className="card">
			<h2>Symulacje z ostatnich 7 dni</h2>
			{stats.total === 0 ? (
				<p>Brak zakończonych prób w tym okresie.</p>
			) : (
				<>
					<p>
						Zakończono {stats.total} prób. Pominięto {stats.skipped}.
						Interwencji wymagało {stats.manual} (
						{format.format((100 * stats.manual) / stats.total)}%).
					</p>
					<table>
						<thead>
							<tr>
								<th>Pomiar</th>
								<th>Próby</th>
								<th>Mediana</th>
								<th>p95</th>
							</tr>
						</thead>
						<tbody>
							<tr>
								<th scope="row">Opóźnienie startu</th>
								<td>{stats.lateCount}</td>
								<td>{time(stats.late50)}</td>
								<td>{time(stats.late95)}</td>
							</tr>
							<tr>
								<th scope="row">Czas wykonania</th>
								<td>{stats.total}</td>
								<td>{time(stats.run50)}</td>
								<td>{time(stats.run95)}</td>
							</tr>
						</tbody>
					</table>
					<p>
						Opóźnienie liczymy od zaplanowanego terminu. Starsze próby mogą nie
						mieć tego pomiaru. Wartość p95 oznacza czas, którego nie
						przekroczyło co najmniej 95% prób.
					</p>
				</>
			)}
		</section>
	);
}
