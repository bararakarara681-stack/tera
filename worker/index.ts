import { startRetention } from "./ops/retention";
import { startDryRun } from "./scheduler/dry-run";
import { loadEnv } from "../shared/env";
import { heartbeat } from "../shared/heartbeat";
import { recoverNew } from "../shared/leads/ingest";
import { connect } from "./discord/client";
async function main() {
	const env = loadEnv("worker");
	await recoverNew();
	if (env.DISCORD_BOT_TOKEN && env.DISCORD_CHANNEL_ID)
		await connect(env.DISCORD_BOT_TOKEN, env.DISCORD_CHANNEL_ID);
	else console.info("Discord offline");
	await heartbeat();
	startRetention();
	if (process.env.DRY_RUN === "true") startDryRun();
	setInterval(
		() => heartbeat().catch(() => console.error("HEARTBEAT_FAILED")),
		15000,
	);
	setInterval(
		() => recoverNew().catch(() => console.error("RECOVERY_FAILED")),
		60000,
	);
}
main().catch(() => {
	console.error(
		"Worker startup failed. Check environment, migrations and connections.",
	);
	process.exit(1);
});
