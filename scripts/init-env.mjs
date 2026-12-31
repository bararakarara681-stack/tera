import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const secret = () => randomBytes(32).toString("hex");
const password = secret(),
	redis = secret();
const content = readFileSync(".env.example", "utf8")
	.replace("POSTGRES_PASSWORD=", "POSTGRES_PASSWORD=" + password)
	.replace("REDIS_PASSWORD=", "REDIS_PASSWORD=" + redis)
	.replace("CHANGE_ME", password)
	.replace("CHANGE_ME", redis)
	.replace("AUTH_SECRET=", "AUTH_SECRET=" + secret());
writeFileSync(".env", content, { flag: "wx", mode: 0o600 });
