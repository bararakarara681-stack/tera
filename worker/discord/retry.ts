import { setTimeout as wait } from "node:timers/promises";
export async function retryDelivery<T>(
	deliver: () => Promise<T>,
	pause: (ms: number) => Promise<void> = wait,
) {
	for (const delay of [1000, 5000]) {
		try {
			return await deliver();
		} catch {
			await pause(delay);
		}
	}
	return deliver();
}
