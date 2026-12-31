import { embeddingTTL } from "./embedding-cache";
import { modelRates } from "./model-usage";
import { z } from "zod";
const base = z.object({
	DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
	REDIS_URL: z.url({ protocol: /^rediss?$/ }),
});
const worker = base
	.extend({
		DISCORD_BOT_TOKEN: z.string().optional(),
		DISCORD_CHANNEL_ID: z.string().optional(),
	})
	.superRefine((env, ctx) => {
		if (env.DISCORD_BOT_TOKEN && !/^\d+$/.test(env.DISCORD_CHANNEL_ID || ""))
			ctx.addIssue({
				code: "custom",
				path: ["DISCORD_CHANNEL_ID"],
				message: "Missing channel",
			});
		if (env.DISCORD_CHANNEL_ID && !env.DISCORD_BOT_TOKEN)
			ctx.addIssue({
				code: "custom",
				path: ["DISCORD_BOT_TOKEN"],
				message: "Missing token",
			});
	});
const web = base.extend({
	AUTH_SECRET: z.string().min(32),
	AUTH_URL: z.url({ protocol: /^https?$/ }),
});
type Source = Record<string, string | undefined>;
export function loadEnv(
	name: "worker",
	source?: Source,
): z.infer<typeof worker>;
export function loadEnv(name: "web", source?: Source): z.infer<typeof web>;
export function loadEnv(name: "web" | "worker", source: Source = process.env) {
	embeddingTTL(source.EMBEDDING_CACHE_TTL_SECONDS);
	modelRates(source.AI_RATES_USD_PER_MILLION);
	const result = (name === "worker" ? worker : web).safeParse(source);
	if (!result.success)
		throw new Error(
			"Invalid configuration: " +
				result.error.issues.map((i) => i.path.join(".")).join(", "),
		);
	return result.data;
}
