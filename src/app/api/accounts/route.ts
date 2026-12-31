import { authorized } from "@/auth";
import { profiles } from "../../../../shared/accounts";
export function GET() {
	return authorized(["ADMIN"], async () => Response.json(await profiles()));
}
