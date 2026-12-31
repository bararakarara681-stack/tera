import { checkHealth } from "../../../../shared/heartbeat";

export async function GET() {
	const health = await checkHealth();
	return Response.json(health, {
		status: Object.values(health).every(Boolean) ? 200 : 503,
		headers: { "Cache-Control": "no-store" },
	});
}
