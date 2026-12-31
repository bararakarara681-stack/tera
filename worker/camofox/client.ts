export class BrowserError extends Error {
	readonly status: number;
	constructor(status: number) {
		super(`CAMOFOX_HTTP_${status}`);
		this.status = status;
	}
}

export function browserClient(endpoint: string, key: string, userId: string) {
	if (!key || !userId) throw new Error("CAMOFOX_CONFIG");
	async function request(path: string, method = "GET", body?: object) {
		const response = await fetch(new URL(path, endpoint), {
			method,
			redirect: "error",
			signal: AbortSignal.timeout(60000),
			headers: {
				authorization: `Bearer ${key}`,
				"content-type": "application/json",
			},
			body: body ? JSON.stringify({ ...body, userId }) : undefined,
		});
		if (!response.ok) {
			await response.body?.cancel();
			throw new BrowserError(response.status);
		}
		return response;
	}
	return {
		async withTab<T>(
			url: string,
			use: (tab: {
				snapshot: () => Promise<string>;
				screenshot: () => Promise<Buffer>;
				upload: (path: string) => Promise<void>;
			}) => Promise<T>,
		) {
			const { tabId } = await (
				await request("/tabs", "POST", {
					url,
					sessionKey: crypto.randomUUID(),
					trace: true,
				})
			).json();
			if (typeof tabId !== "string" || !/^[-a-zA-Z0-9_]+$/.test(tabId))
				throw new Error("CAMOFOX_TAB");
			const path = "/tabs/" + tabId;
			const owner = "?userId=" + encodeURIComponent(userId);
			try {
				return await use({
					async snapshot() {
						const { snapshot } = await (
							await request(path + "/snapshot" + owner)
						).json();
						if (typeof snapshot !== "string")
							throw new Error("CAMOFOX_SNAPSHOT");
						return snapshot;
					},
					async screenshot() {
						const response = await request(path + "/screenshot" + owner);
						if (
							response.headers.get("content-type")?.split(";")[0] !==
							"image/png"
						)
							throw new Error("CAMOFOX_SCREENSHOT");
						return Buffer.from(await response.arrayBuffer());
					},
					async upload(file: string) {
						const response = await request(path + "/upload", "POST", {
							path: file,
						});
						await response.body?.cancel();
					},
				});
			} finally {
				await request(path + owner, "DELETE");
			}
		},
	};
}
