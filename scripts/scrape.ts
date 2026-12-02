import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AuthExpiredError, fetchAllOpenings, latestSessionId, parseAthenaCookie } from "../lib/cedt-api.ts";
import { toRow } from "../lib/normalize.ts";
import { notify } from "../lib/notify.ts";
import type { RawOpening } from "../lib/raw.ts";
import { syncOpenings } from "../lib/sync.ts";

const { values: args } = parseArgs({
  options: {
    "from-json": { type: "string" },
    geocache: { type: "string" },
    "dry-run": { type: "boolean", default: false },
  },
});

const log = (m: string) => console.log(`${new Date().toISOString()} ${m}`);

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set (put it in .env.local)`);
  return v;
}

async function getRaw(): Promise<{ raws: RawOpening[]; source: "api" | "json-import" }> {
  if (args["from-json"]) {
    const raws = JSON.parse(await readFile(args["from-json"], "utf8")) as RawOpening[];
    log(`read ${raws.length} openings from ${args["from-json"]}`);
    return { raws, source: "json-import" };
  }
  const cookie = parseAthenaCookie(env("CEDT_COOKIE"));
  if (!cookie) throw new Error("CEDT_COOKIE does not contain an athena_session value");
  const sessionId = await latestSessionId(cookie);
  log(`session ${sessionId}`);
  return { raws: await fetchAllOpenings(cookie, sessionId, log), source: "api" };
}

async function seedGeocache(db: SupabaseClient, file: string) {
  const cache = JSON.parse(await readFile(file, "utf8")) as Record<
    string,
    { lat: number | null; lng: number | null; precision: string; source: string; query?: string; updatedAt: string }
  >;
  const rows = Object.entries(cache).map(([location_key, g]) => ({
    location_key,
    lat: g.lat,
    lng: g.lng,
    precision: g.precision,
    source: g.source,
    query: g.query ?? null,
    updated_at: g.updatedAt,
  }));
  const { error } = await db.from("geocodes").upsert(rows, { onConflict: "location_key", ignoreDuplicates: true });
  if (error) throw new Error(`seed geocodes: ${error.message}`);
  log(`seeded ${rows.length} geocodes from ${file}`);
}

async function revalidateSite() {
  const site = process.env.SITE_URL;
  const secret = process.env.REVALIDATE_SECRET;
  if (!site || !secret) return log("SITE_URL/REVALIDATE_SECRET not set — site will refresh within its cache window");
  try {
    const res = await fetch(new URL("/api/revalidate", site), {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
    });
    log(`revalidate ${site}: HTTP ${res.status}`);
  } catch (e) {
    log(`revalidate failed: ${(e as Error).message}`);
  }
}

async function main() {
  if (args["dry-run"]) {
    const { raws } = await getRaw();
    const rows = raws.map(toRow);
    log(`dry run: ${rows.length} rows, e.g. ${JSON.stringify(rows[0], null, 2)}`);
    return;
  }

  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });
  if (args.geocache) {
    await seedGeocache(db, args.geocache);
    if (!args["from-json"]) return;
  }

  const run = await db
    .from("scrape_runs")
    .insert({ source: args["from-json"] ? "json-import" : "api" })
    .select("id")
    .single();
  if (run.error) throw new Error(`create scrape_run: ${run.error.message}`);
  const runId = (run.data as { id: number }).id;
  const finish = (fields: Record<string, unknown>) =>
    db.from("scrape_runs").update({ finished_at: new Date().toISOString(), ...fields }).eq("id", runId);

  try {
    const { raws } = await getRaw();
    const r = await syncOpenings(db, raws, log);
    await finish({
      status: "success",
      session_id: r.sessionId,
      total: r.total,
      new_count: r.newCount,
      closed_count: r.closedCount,
    });
    if (r.newCount > 0 && !args["from-json"]) {
      await notify(
        {
          level: "info",
          title: `ตำแหน่งใหม่ ${r.newCount} ตำแหน่ง`,
          message: `ทั้งหมด ${r.total} ตำแหน่ง · ปิดไป ${r.closedCount}`,
          fields: r.newOpenings.map((o) => ({ name: o.company || "-", value: `${o.title}\n💰 ${o.salary}` })),
        },
        log,
      );
    }
    await revalidateSite();
  } catch (e) {
    const auth = e instanceof AuthExpiredError;
    await finish({ status: auth ? "auth_expired" : "failed", error: (e as Error).message.slice(0, 500) });
    await notify(
      auth
        ? {
            level: "warn",
            title: "cookie หมดอายุ",
            message: "ล็อกอิน cedtintern ใหม่แล้ว set cookie ใหม่บน server",
          }
        : { level: "error", title: "scrape ล้มเหลว", message: (e as Error).message.slice(0, 1000) },
      log,
    );
    await revalidateSite(); // so the site can show the failed status
    throw e;
  }
}

main().catch((e) => {
  console.error(`${new Date().toISOString()} ERROR ${(e as Error).message}`);
  process.exit(1);
});
