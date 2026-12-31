import Link from "next/link";
import type { ReactNode } from "react";
import { requireRole, signOut } from "@/auth";

export default async function Panel({ children }: { children: ReactNode }) {
	const user = await requireRole(["ADMIN", "OPERATOR"]);
	return (
		<div className="studio">
			<header>
				<nav>
					<Link href="/leads" className="brand">
						<svg
							aria-hidden="true"
							viewBox="0 0 32 32"
							width="32"
							height="32"
							fill="none"
							stroke="currentColor"
							strokeWidth="2"
						>
							<path d="M4 29V3h15a9 9 0 0 1 0 18H9v8m0-14h10a3 3 0 1 0 0-6H9v6Z" />
						</svg>
						Proportio Studio
					</Link>
					<Link href="/">Pulpit</Link>
					<Link href="/leads">Leady</Link>
					<Link href="/portfolio">Portfolio</Link>
					<Link href="/logs">Dziennik</Link>
					{user.role === "ADMIN" && <Link href="/accounts">Konta</Link>}
					{user.role === "ADMIN" && <Link href="/settings">Ustawienia</Link>}
					<form
						action={async () => {
							"use server";
							await signOut({ redirectTo: "/login" });
						}}
					>
						<button type="submit" className="plain">
							Wyloguj
						</button>
					</form>
				</nav>
			</header>
			<main>{children}</main>
		</div>
	);
}
