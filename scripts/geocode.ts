// Usage: pnpm geocode [path/to/cedt_openings_raw.json]
// Run after each scrape (the web server also does this in the background).

import { readFile } from "node:fs/promises";
import path from "node:path";
import { geocodeMissing } from "../lib/geocode.ts";
import type { RawOpening } from "../lib/raw.ts";

const jsonPath = path.resolve(
  process.argv[2] ?? process.env.OPENINGS_JSON_PATH ?? path.join(process.cwd(), "..", "cedt_openings_raw.json"),
);
const cachePath = path.resolve(process.env.GEOCACHE_PATH ?? path.join(process.cwd(), "data", "geocache.json"));

const openings = JSON.parse(await readFile(jsonPath, "utf8")) as RawOpening[];
console.log(`${openings.length} openings from ${jsonPath}`);
const { added, failed } = await geocodeMissing(openings, cachePath, console.log);
console.log(`done: ${added} located, ${failed} not found → ${cachePath}`);
