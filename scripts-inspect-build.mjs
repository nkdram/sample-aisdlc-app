import { readFileSync } from "node:fs";

const s = readFileSync(".next/server/app/page_client-reference-manifest.js", "utf8");
const i = s.indexOf("crash");
console.log(s.slice(Math.max(0, i - 300), i + 300));
