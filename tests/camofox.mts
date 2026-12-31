import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { BrowserError, browserClient } from "../worker/camofox/client.ts";

const endpoint = "http://127.0.0.1:9377";
const key = process.env.CAMOFOX_ACCESS_KEY;
assert(key);
const headers = { authorization: "Bearer " + key };
for (let i = 0; i < 60; i++) {
	if (
		await fetch(endpoint + "/health")
			.then((r) => r.ok)
			.catch(() => false)
	)
		break;
	await wait(1000);
}
assert((await fetch(endpoint + "/health")).ok);
assert([401, 403].includes((await fetch(endpoint + "/tabs")).status));
const docs = await fetch(endpoint + "/docs/", { headers });
console.log("GET /docs/", docs.status);
assert([200, 404].includes(docs.status));
const spec = await (
	await fetch(endpoint + "/openapi.json", { headers })
).json();
assert(spec.paths["/tabs/{tabId}/upload"]);
const user = "synthetic";
const list = async () =>
	await (await fetch(endpoint + "/tabs?userId=" + user, { headers })).json();
const initial = await list();
const dir = "/tmp/studio-upload";
await mkdir(dir, { recursive: true });
await writeFile(dir + "/sample.txt", "synthetic");
await writeFile("/tmp/outside.txt", "synthetic");
const server = createServer((_, res) => {
	res.setHeader("Content-Type", "text/html");
	res.end(
		'<h1>Studio fixture</h1><input type="file" onchange="document.querySelector(\'h1\').textContent=this.files[0].name">',
	);
});
await new Promise<void>((resolve) => server.listen(8931, "127.0.0.1", resolve));
try {
	await browserClient(endpoint, key, user).withTab(
		"http://127.0.0.1:8931/",
		async (tab) => {
			assert.match(await tab.snapshot(), /Studio fixture/);
			assert.equal(
				(await tab.screenshot()).subarray(0, 8).toString("hex"),
				"89504e470d0a1a0a",
			);
			await assert.rejects(
				tab.upload("/tmp/outside.txt"),
				(e) => e instanceof BrowserError && [400, 403].includes(e.status),
			);
			await tab.upload(dir + "/sample.txt");
			assert.match(await tab.snapshot(), /sample.txt/);
		},
	);
	assert.deepEqual(await list(), initial);
	console.log("Camofox contract OK");
} finally {
	server.close();
}
