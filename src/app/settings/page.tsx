import { requireRole } from "@/auth";
import { sql } from "../../../shared/db";
import Switch from "./switch";
export default async function Settings() {
	await requireRole(["ADMIN"]);
	const [settings] =
		await sql`select global_kill_switch from brand_settings where id=1`;
	return (
		<>
			<small>Administracja</small>
			<h1>Ustawienia</h1>
			<section className="card">
				<h2>Globalny wyłącznik</h2>
				<p>
					Wstrzymanie blokuje zatwierdzanie ofert i rozpoczęcie kolejnych
					działań. Zadania pozostają w bazie.
				</p>
				<Switch initial={settings.global_kill_switch} />
			</section>
		</>
	);
}
