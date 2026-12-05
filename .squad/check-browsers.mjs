import { readdirSync, existsSync } from "node:fs";
for (const p of [
  "/workspace/toolcache/xdg/ms-playwright",
  process.env.HOME + "/.cache/ms-playwright",
]) {
  console.log(p, existsSync(p) ? readdirSync(p).join(",") : "missing");
}
