import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

export const sql = postgres(
	process.env.DATABASE_URL ?? "postgres://localhost/studio",
	{
		idle_timeout: 3,
		connect_timeout: 3,
		max: 5,
	},
);
export const db = drizzle(sql);
