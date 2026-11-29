import path from "node:path";

/** Scraper output (part 1). Override with OPENINGS_JSON_PATH in .env.local. */
export const OPENINGS_JSON_PATH = path.resolve(
  process.env.OPENINGS_JSON_PATH ?? path.join(process.cwd(), "..", "cedt_openings_raw.json"),
);

export const GEOCACHE_PATH = path.resolve(
  process.env.GEOCACHE_PATH ?? path.join(process.cwd(), "data", "geocache.json"),
);

export const SITE_BASE = "https://cedtintern.cp.eng.chula.ac.th";
