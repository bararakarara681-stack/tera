import PreparationReport from "./preparation-report";
import SimulationReport from "./simulation-report";
import Link from "next/link";
import { requireRole } from "@/auth";
import { sql } from "../../shared/db";
import { checkHealth } from "../../shared/heartbeat";
import Panel from "./panel";

const alerts: Record<string, string> = {
	ARTIFACT_RETENTION: "Nie udało się usunąć wygasłych dowodów.",
	DISPATCH: "Błąd przekazywania zadań do kolejki.",
	DRY_RUN_QUEUE:
		"Błąd workera symulacji. Sprawdź dziennik przed kolejną próbą.",
};
export default async function Home() {
	const user = await requireRole(["ADMIN", "OPERATOR"]);
	const [health, [stats], alarms, issues] = await Promise.all([
		checkHealth(),
		sql`with today as (select date_trunc('day',now(),'Europe/Warsaw') as start)
select (select global_kill_switch from brand_settings where id=1) as stopped,
(select count(*) from leads where created_at>=today.start) as leads,
(select count(*) from leads where created_at>=today.start and status='SKIPPED') as skipped,
(select count(*) from task_dry_runs where finished_at>=today.start and status='DONE') as done from today`,
		sql`select code from worker_alerts order by opened_at desc`,
		sql`select t.id,t.lead_id,t.task_type,r.status from task_dry_runs r join tasks t on t.id=r.task_id where r.status='NEEDS_HUMAN' or (r.status='STARTED' and r.started_at<now()-interval '5 minutes') order by r.started_at desc limit 20`,
	]);
	return (
		<Panel>
			<small>Dzisiaj · czas polski</small>
			<h1>Pulpit studia</h1>
			{stats.stopped && (
				<p role="alert" className="notice">
					Kolejka wstrzymana. Zatwierdzanie ofert jest zablokowane.
				</p>
			)}
			{alarms.map((a) => (
				<p className="notice" role="alert" key={a.code}>
					{alerts[a.code] ?? a.code}
				</p>
			))}
			<div className="metrics">
				{[
					["Nowe zapytania", stats.leads],
					["Pominięte z dzisiejszych", stats.skipped],
					["Ukończone symulacje", stats.done],
				].map(([label, count]) => (
					<div className="card" key={label}>
						{label}
						<strong>{count}</strong>
					</div>
				))}
			</div>
			<div className="zones">
				<section className="card">
					<h2>Stan usług</h2>
					{Object.entries({
						PostgreSQL: health.database,
						Redis: health.redis,
						Worker: health.worker,
					}).map(([name, ok]) => (
						<p className="row" key={name}>
							{name}
							<strong role={ok ? undefined : "alert"}>
								{ok ? "Działa" : "Brak sygnału"}
							</strong>
						</p>
					))}
					{user.role === "ADMIN" && (
						<Link href="/settings">Zarządzaj kolejką</Link>
					)}
				</section>
				<section className="card">
					<h2>Do sprawdzenia</h2>
					{!issues.length ? (
						<p>Brak symulacji wymagających interwencji.</p>
					) : (
						issues.map((row) => (
							<p key={row.id}>
								<Link href={`/logs?lead=${row.lead_id}`}>{row.task_type}</Link>{" "}
								·{" "}
								{row.status === "STARTED"
									? "Brak wyniku od ponad 5 minut"
									: "Niepewny wynik"}
							</p>
						))
					)}
					<Link href="/logs">Przejdź do dziennika</Link>
				</section>
			</div>
			{user.role === "ADMIN" && <PreparationReport />}
			<SimulationReport />
		</Panel>
	);
}
