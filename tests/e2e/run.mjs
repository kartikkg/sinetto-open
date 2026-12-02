// Runs the end-to-end suites one after another against a running server
// (see lib.mjs for the settings). `npm run test:e2e -- posts clubs` runs some.
import { spawnSync } from "node:child_process";
import path from "node:path";

const ALL = ["posts", "reactions", "clubs", "accounts", "tracking"];
const chosen = process.argv.slice(2).filter((a) => ALL.includes(a));
const suites = chosen.length ? chosen : ALL;

const failed = [];
for (const suite of suites) {
  console.log(`\n━━ ${suite} ━━`);
  const started = Date.now();
  const result = spawnSync(process.execPath, [path.join(import.meta.dirname, `${suite}.mjs`)], { stdio: "inherit" });
  console.log(`(${suite}: ${Math.round((Date.now() - started) / 1000)}s)`);
  if (result.status !== 0) failed.push(suite);
}

console.log(failed.length ? `\nFailed: ${failed.join(", ")}` : `\nAll ${suites.length} suites passed.`);
process.exit(failed.length ? 1 : 0);
