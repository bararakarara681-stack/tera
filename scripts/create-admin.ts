import { hash } from "bcryptjs";
import { z } from "zod";
import { sql, db } from "../shared/db";
import { users } from "../shared/db/schema";

async function createAdmin() {
	const email = z.email().parse(process.argv[2]?.trim().toLowerCase());
	if (process.stdin.isTTY || !process.env.DATABASE_URL) throw new Error();
	process.stdin.setEncoding("utf8");
	let input = "";
	for await (const chunk of process.stdin) input += chunk;
	const password = input.replace(/\r?\n$/, "");
	if (password.length < 12 || Buffer.byteLength(password) > 72)
		throw new Error();
	await db
		.insert(users)
		.values({ email, role: "ADMIN", passwordHash: await hash(password, 12) });
	console.log("Utworzono administratora.");
}
createAdmin()
	.catch(() => {
		console.error(
			"Sprawdź adres, unikalność konta, DATABASE_URL i hasło na stdin (min. 12 znaków, maks. 72 bajty).",
		);
		process.exitCode = 1;
	})
	.finally(() => sql.end());
