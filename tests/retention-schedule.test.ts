import { expect, test, vi } from "vitest";
import { monitor } from "../worker/ops/alerts";
import { startRetention } from "../worker/ops/retention";

vi.mock("../worker/ops/alerts", () => ({ monitor: vi.fn(async () => {}) }));

test("retention runs on startup and once per hour", async () => {
	vi.useFakeTimers();
	try {
		startRetention();
		await vi.advanceTimersByTimeAsync(3599999);
		expect(monitor).toHaveBeenCalledExactlyOnceWith(
			"ARTIFACT_RETENTION",
			expect.any(Function),
		);
		await vi.advanceTimersByTimeAsync(1);
		expect(monitor).toHaveBeenCalledTimes(2);
	} finally {
		vi.clearAllTimers();
		vi.useRealTimers();
	}
});
