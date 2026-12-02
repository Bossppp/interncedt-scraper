import type { SupabaseClient } from "@supabase/supabase-js";
import { geocodeOne } from "./geocode.ts";
import { toRow } from "./normalize.ts";
import type { RawOpening } from "./raw.ts";

const CHUNK = 100;

function chunks<T>(xs: T[], n = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

function check<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
}

export async function syncOpenings(
  db: SupabaseClient,
  raws: RawOpening[],
  log: (m: string) => void = console.log,
): Promise<{
  sessionId: number;
  total: number;
  newCount: number;
  closedCount: number;
  newOpenings: { company: string; title: string; salary: string }[];
}> {
  const published = raws.filter((o) => o.isPublished !== false);
  if (!published.length) throw new Error("scrape returned 0 openings — refusing to mark everything closed");
  const sessionId = Math.max(...published.map((o) => o.sessionId));
  const now = new Date().toISOString();

  const existing = check(
    await db.from("openings").select("opening_id").eq("session_id", sessionId),
    "read existing openings",
  ) as { opening_id: number }[];
  const known = new Set(existing.map((r) => r.opening_id));

  const rows = published.map((o) => ({ ...toRow(o), is_active: true, last_seen_at: now, updated_at: now }));
  for (const part of chunks(rows)) {
    check(await db.from("openings").upsert(part, { onConflict: "opening_id" }), "upsert openings");
  }
  for (const part of chunks(published)) {
    check(
      await db
        .from("openings_raw")
        .upsert(part.map((o) => ({ opening_id: o.openingId, raw: o, fetched_at: now })), { onConflict: "opening_id" }),
      "upsert openings_raw",
    );
  }

  // Anything in this session we didn't see this time has been taken down.
  const seen = rows.map((r) => r.opening_id);
  const closed = check(
    await db
      .from("openings")
      .update({ is_active: false, updated_at: now })
      .eq("session_id", sessionId)
      .eq("is_active", true)
      .not("opening_id", "in", `(${seen.join(",")})`)
      .select("opening_id"),
    "close missing openings",
  ) as { opening_id: number }[];

  const fresh = rows.filter((r) => !known.has(r.opening_id));
  const newCount = fresh.length;
  log(`openings: ${rows.length} total, ${newCount} new, ${closed.length} closed`);

  await geocodeNew(db, published, log);
  return {
    sessionId,
    total: rows.length,
    newCount,
    closedCount: closed.length,
    newOpenings: fresh.map((r) => ({
      company: r.company_name_en || r.company_name_th,
      title: r.title,
      salary: r.salary_text,
    })),
  };
}

async function geocodeNew(db: SupabaseClient, raws: RawOpening[], log: (m: string) => void) {
  const have = new Set(
    (check(await db.from("geocodes").select("location_key"), "read geocodes") as { location_key: string }[]).map(
      (r) => r.location_key,
    ),
  );
  const todo = new Map<string, RawOpening>();
  for (const o of raws) {
    const k = toRow(o).location_key;
    if (!have.has(k) && !todo.has(k)) todo.set(k, o);
  }
  if (!todo.size) return;
  log(`geocoding ${todo.size} new office(s)…`);
  let i = 0;
  for (const [key, o] of todo) {
    i++;
    try {
      const g = await geocodeOne(o);
      check(
        await db.from("geocodes").upsert({
          location_key: key,
          lat: g.lat,
          lng: g.lng,
          precision: g.precision,
          source: g.source,
          query: g.query ?? null,
          updated_at: g.updatedAt,
        }),
        "upsert geocode",
      );
      log(`  [${i}/${todo.size}] ${g.precision.padEnd(8)} ${o.company?.companyNameEn ?? ""}`);
    } catch (e) {
      // Not stored, so it is retried on the next run.
      log(`  [${i}/${todo.size}] error    ${o.company?.companyNameEn ?? ""}: ${(e as Error).message}`);
    }
  }
}
