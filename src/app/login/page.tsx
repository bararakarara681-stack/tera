import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import "./login.css";

async function login(data: FormData) {
	"use server";
	try {
		await signIn("credentials", {
			email: data.get("email"),
			password: data.get("password"),
			redirectTo: "/leads",
		});
	} catch (error) {
		if (!(error instanceof AuthError)) throw error;
		redirect("/login?error=1");
	}
}

export default async function Login({
	searchParams,
}: {
	searchParams: Promise<{ error?: string }>;
}) {
	const { error } = await searchParams;
	return (
		<main className="studio-login">
			<form action={login}>
				<p>PROPORTIO STUDIO</p>
				<h1>Panel studia</h1>
				<label>
					Adres e-mail
					<input name="email" type="email" autoComplete="username" required />
				</label>
				<label>
					Hasło
					<input
						name="password"
						type="password"
						autoComplete="current-password"
						required
					/>
				</label>
				{error && (
					<span role="alert">Nie udało się zalogować. Sprawdź dane konta.</span>
				)}
				<button type="submit">Zaloguj się</button>
			</form>
		</main>
	);
}
