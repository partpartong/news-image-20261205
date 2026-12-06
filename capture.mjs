// capture.mjs — renders frontpage.html into entry.png at exactly 1024x1024.
// Uses the headless Chrome shell bundled in the makefun workspace; no npm
// dependencies, Node 18+. Run from this directory with: node capture.mjs
// Exits non-zero (and leaves no stale entry.png behind) on any failure.

import { spawn } from "node:child_process";
import { accessSync, constants, statSync, unlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const folder = dirname(fileURLToPath(import.meta.url));
const page = join(folder, "frontpage.html");
const target = join(folder, "entry.png");
const shell = resolve(folder, "..", "chrome-headless-shell-linux64", "chrome-headless-shell");
const CEILING = 1024 * 1024;

function runChrome() {
  return new Promise((done) => {
    const child = spawn(
      shell,
      [
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--hide-scrollbars",
        "--force-device-scale-factor=1",
        "--window-size=1024,1024",
        `--screenshot=${target}`,
        pathToFileURL(page).href,
      ],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
    let stderr = "";
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", (err) => done({ ok: false, why: `could not start chrome: ${err.message}` }));
    child.on("close", (code) =>
      done(code === 0 ? { ok: true } : { ok: false, why: `chrome exited ${code}: ${stderr.slice(-800)}` })
    );
  });
}

try {
  accessSync(shell, constants.X_OK);
} catch {
  console.error(`chrome shell not executable at ${shell}`);
  process.exit(1);
}

const outcome = await runChrome();
if (!outcome.ok) {
  console.error(outcome.why);
  process.exit(1);
}

let size;
try {
  size = statSync(target).size;
} catch {
  console.error("chrome finished but entry.png was not created");
  process.exit(1);
}
if (size > CEILING) {
  unlinkSync(target);
  console.error(`entry.png is ${size} bytes, over the ${CEILING} byte cap — removed`);
  process.exit(1);
}
console.log(`entry.png rendered: ${size} bytes`);
