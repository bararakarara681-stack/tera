import { expect, test, vi } from "vitest";
import { retryDelivery } from "../worker/discord/retry";
test("transient failure retries but never exceeds three attempts", async () => {
	const deliver = vi.fn().mockRejectedValue(new Error("offline"));
	await expect(retryDelivery(deliver, async () => {})).rejects.toThrow(
		"offline",
	);
	expect(deliver).toHaveBeenCalledTimes(3);
});
