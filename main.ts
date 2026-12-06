// main.ts — entrypoint of the news-image-20261205 entry ("Leaflets Over Havana").
// The poster ships in this repo as entry.png. This program checks it is a
// genuine 1024x1024, 8-bit RGB PNG under the 1 MiB cap, then publishes it
// byte-for-byte into $MAKEFUN_OUTPUT_DIR (or ./output when unset) and prints
// a receipt carrying the sha256 of the published file.
// Run with: node main.ts [--check-only]
//   --check-only   validate entry.png and print the receipt without publishing.
// Node 22+, standard library only, no dependencies.

import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const POSTER = "entry.png";
const SOURCE = join(ROOT, POSTER);
const DEST_DIR = process.env.MAKEFUN_OUTPUT_DIR
  ? resolve(process.env.MAKEFUN_OUTPUT_DIR)
  : join(ROOT, "output");
const DEST = join(DEST_DIR, POSTER);

const BYTE_CAP = 1024 * 1024;
const EDGE = 1024;
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const TRAILER = Buffer.from([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);

interface PosterReport {
  wide: number;
  tall: number;
  depth: number;
  colour: number;
  bytes: number;
  digest: string;
}

function reject(reason: string): never {
  throw new Error(`${POSTER} rejected — ${reason}`);
}

function digestOf(data: Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

// IHDR layout: 8-byte signature, 4-byte length, "IHDR", then width (4),
// height (4), bit depth (1), colour type (1).
function headerOf(data: Buffer): { wide: number; tall: number; depth: number; colour: number } {
  if (data.length < 33) reject("too short for a PNG header");
  if (!data.subarray(0, 8).equals(SIGNATURE)) reject("bad PNG signature");
  if (data.toString("latin1", 12, 16) !== "IHDR") reject("first chunk is not IHDR");
  return {
    wide: data.readUInt32BE(16),
    tall: data.readUInt32BE(20),
    depth: data[24],
    colour: data[25],
  };
}

function audit(data: Buffer): PosterReport {
  if (data.length === 0) reject("file is empty");
  if (data.length > BYTE_CAP) reject(`is ${data.length} bytes, over the ${BYTE_CAP} byte cap`);
  if (!data.subarray(data.length - 8).equals(TRAILER)) reject("missing IEND — file looks truncated");
  const header = headerOf(data);
  if (header.wide !== EDGE || header.tall !== EDGE) {
    reject(`is ${header.wide}x${header.tall}, must be ${EDGE}x${EDGE}`);
  }
  if (header.depth !== 8) reject(`bit depth is ${header.depth}, must be 8`);
  if (header.colour !== 2) reject(`colour type is ${header.colour}, must be 2 (RGB)`);
  return { ...header, bytes: data.length, digest: digestOf(data) };
}

function run(): void {
  const checkOnly = process.argv.includes("--check-only");
  if (!existsSync(SOURCE)) reject(`not found at ${SOURCE}`);
  const report = audit(readFileSync(SOURCE));
  const summary =
    `${POSTER} (${report.wide}x${report.tall}, ${report.depth}-bit RGB, ` +
    `${report.bytes} bytes) — sha256 ${report.digest}`;
  if (checkOnly) {
    console.log(`checked ${summary} (nothing published)`);
    return;
  }
  mkdirSync(DEST_DIR, { recursive: true });
  copyFileSync(SOURCE, DEST);
  // Re-read the published copy and compare digests, so a partial write
  // can never masquerade as a successful publish.
  if (digestOf(readFileSync(DEST)) !== report.digest) {
    reject("published copy digest mismatch");
  }
  console.log(`published ${summary} to ${DEST_DIR}`);
}

run();
