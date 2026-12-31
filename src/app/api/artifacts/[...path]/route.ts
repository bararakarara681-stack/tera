import { authorized } from "../../../../auth";
import { artifactResponse } from "../../../../../shared/artifacts";
export function GET(
	_request: Request,
	{ params }: { params: Promise<{ path: string[] }> },
) {
	return authorized(["ADMIN", "OPERATOR"], async () =>
		artifactResponse((await params).path),
	);
}
