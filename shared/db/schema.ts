import { boolean, pgTable, text, uuid, timestamp } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
	id: uuid("id").primaryKey().defaultRandom(),
	email: text("email").notNull().unique(),
	passwordHash: text("password_hash").notNull(),
	role: text("role", { enum: ["ADMIN", "OPERATOR"] })
		.notNull()
		.default("OPERATOR"),
	active: boolean("active").notNull().default(true),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});
export type PanelUser = Pick<
	typeof users.$inferSelect,
	"id" | "email" | "role"
>;
export type UserRole = PanelUser["role"];
