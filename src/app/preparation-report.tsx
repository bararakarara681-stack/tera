import { preparationMetrics } from "../../shared/preparation";

const usd = new Intl.NumberFormat("pl-PL", {
	style: "currency",
	currency: "USD",
	maximumFractionDigits: 8,
});
export default async function PreparationReport() {
	const stats = await preparationMetrics();
	return (
		<section className="card">
			<h2>Przygotowanie ofert z ostatnich 7 dni</h2>
			<p>
				Raport obejmuje generowanie i ponowne generowanie szkiców. Pomija ręczne
				edycje i indeksowanie portfolio.
			</p>
			{!stats.attempts ? (
				<p>Brak prób przygotowania oferty w tym okresie.</p>
			) : (
				<>
					<p>
						Liczba prób {stats.attempts} · nieudane {stats.failed} (
						{((100 * stats.failed) / stats.attempts).toLocaleString("pl-PL", {
							maximumFractionDigits: 1,
						})}
						%)
					</p>
					<p>
						Czas przygotowania · mediana {stats.p50} ms · p95 {stats.p95} ms
					</p>
					<p>
						Wywołania AI {stats.calls} · leady z ofertą przygotowaną przez AI{" "}
						{stats.prepared}
					</p>
					<p>Ponowne użycia wektorów · {stats.reused}</p>
					{stats.unpriced > 0 ? (
						<p>
							Brakuje stawek lub danych o tokenach dla {stats.unpriced} wywołań.
							Nie można obliczyć pełnej średniej.
						</p>
					) : stats.perLead !== null ? (
						<p>
							Szacowany koszt AI na przygotowany lead z uwzględnieniem ponowień{" "}
							<strong>{usd.format(stats.perLead)}</strong>
						</p>
					) : null}
				</>
			)}
		</section>
	);
}
