import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "../shared/db";
import { users, type PanelUser, type UserRole } from "../shared/db/schema";

export const { handlers, auth, signIn, signOut } = NextAuth({
	pages: { signIn: "/login" },
	session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
	callbacks: {
		session({ session, token }) {
			if (token.sub) session.user.id = token.sub;
			return session;
		},
	},
	providers: [
		Credentials({
			credentials: { email: { type: "email" }, password: { type: "password" } },
			async authorize({ email, password }) {
				if (
					typeof email !== "string" ||
					typeof password !== "string" ||
					Buffer.byteLength(password) > 72
				)
					return null;
				const [row] = await db
					.select()
					.from(users)
					.where(eq(users.email, email.trim().toLowerCase()));
				if (!row?.active || !(await compare(password, row.passwordHash)))
					return null;
				return { id: row.id, email: row.email };
			},
		}),
	],
});

// Roles and revocation are checked against the database on every protected request.
async function currentUser(): Promise<PanelUser | null> {
	const id = (await auth())?.user?.id;
	if (!id) return null;
	const [row] = await db
		.select({
			id: users.id,
			email: users.email,
			role: users.role,
			active: users.active,
		})
		.from(users)
		.where(eq(users.id, id));
	if (!row?.active) return null;
	return { id: row.id, email: row.email, role: row.role };
}

export async function requireRole(allowed: UserRole[]): Promise<PanelUser> {
	const user = await currentUser();
	if (!user) redirect("/login");
	if (!allowed.includes(user.role)) redirect("/leads");
	return user;
}

export async function authorized(
	roles: UserRole[],
	action: (user: PanelUser) => Promise<Response>,
): Promise<Response> {
	const user = await currentUser();
	if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
	if (!roles.includes(user.role))
		return Response.json({ error: "FORBIDDEN" }, { status: 403 });
	return action(user);
}
