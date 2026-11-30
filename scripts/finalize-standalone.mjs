// Copies the single-file build to standalone/ai-policy-foundry-standalone.html
import { copyFileSync, mkdirSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = resolve(root, "dist-standalone/standalone.html");
const outDir = resolve(root, "standalone");
const dest = resolve(outDir, "ai-policy-foundry-standalone.html");
mkdirSync(outDir, { recursive: true });
copyFileSync(src, dest);
console.log(`Standalone app: ${dest} (${(statSync(dest).size / 1024).toFixed(0)} KB)`);
