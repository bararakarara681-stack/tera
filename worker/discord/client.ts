import { retryDelivery } from "./retry";
import { Client, GatewayIntentBits as Intent, Events } from "discord.js";
import { parseAlert } from "./parser";
import type { AlertMessage } from "../../shared/types/discord-lead";
import { ingest } from "../../shared/leads/ingest";
import { sql } from "../../shared/db";
export async function receive(
	message: AlertMessage,
	channel: string,
	now = new Date(),
) {
	if (message.channelId !== channel) return { kind: "ignored" as const };
	const result = parseAlert(message);
	if (result.kind === "lead") return ingest(result.value, now);
	if (result.kind === "invalid")
		await sql`insert into audit_logs(level,event_code,message) values('WARN','DISCORD_PARSER_ERROR',${result.reason})`;
	return result;
}
export async function connect(token: string, channel: string) {
	const client = new Client({
		intents: [Intent.Guilds, Intent.GuildMessages, Intent.MessageContent],
	});
	client.on(Events.MessageCreate, (m) => {
		if (m.channelId !== channel) return;
		retryDelivery(() =>
			receive(
				{
					id: m.id,
					channelId: m.channelId,
					content: m.content,
					embeds: m.embeds.map((e) => e.toJSON()),
				},
				channel,
			),
		).catch(() => console.error("DISCORD_INGEST_FAILED"));
	});
	client.on(Events.Error, () => console.error("DISCORD_CONNECTION_ERROR"));
	await client.login(token);
}
