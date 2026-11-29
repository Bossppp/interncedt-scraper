// Turns office addresses into coordinates and caches them in data/geocache.json.
// Order of preference:
//   1. A Google Maps link the company pasted (exact pin).
//   2. Google Geocoding API, when GOOGLE_MAPS_API_KEY is set.
//   3. OpenStreetMap Nominatim (free, 1 request/second), falling back to the
//      district or postcode centre when the street-level lookup fails.
// Used by both `pnpm geocode` and the server's background refresh.

import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import path from "node:path";
import { findMapUrl, locationKey, tidy, type RawOpening } from "./raw.ts";

export type GeoPrecision = "exact" | "street" | "district" | "none";

export type GeoEntry = {
  lat: number | null;
  lng: number | null;
  precision: GeoPrecision;
  source: "map-link" | "google" | "nominatim" | "manual" | "none";
  query?: string;
  updatedAt: string;
};

export type GeoCache = Record<string, GeoEntry>;

const UA = "cedt-intern-viewer/0.1 (local student project)";

export async function readGeoCache(file: string): Promise<GeoCache> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as GeoCache;
  } catch {
    return {};
  }
}

async function writeGeoCache(file: string, cache: GeoCache) {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  const sorted = Object.fromEntries(Object.entries(cache).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(tmp, JSON.stringify(sorted, null, 2) + "\n");
  await rename(tmp, file);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function coordsFromGoogleUrl(u: string): { lat: number; lng: number } | null {
  const patterns = [
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, // place pin (most precise)
    /@(-?\d+\.\d+),(-?\d+\.\d+)/, // viewport centre
    /[?&](?:q|query|ll|center|destination)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i,
  ];
  for (const p of patterns) {
    const m = u.match(p);
    if (m) return { lat: Number(m[1]), lng: Number(m[2]) };
  }
  return null;
}

async function resolveMapLink(url: string): Promise<{ lat: number; lng: number } | null> {
  const direct = coordsFromGoogleUrl(url);
  if (direct) return direct;
  let current = url;
  for (let i = 0; i < 6; i++) {
    const res = await fetch(current, { redirect: "manual", headers: { "User-Agent": UA } });
    const loc = res.headers.get("location");
    if (!loc) {
      // Final page: coordinates are often embedded in the HTML.
      const body = await res.text();
      return coordsFromGoogleUrl(body) ?? null;
    }
    current = new URL(loc, current).toString();
    const c = coordsFromGoogleUrl(decodeURIComponent(current));
    if (c) return c;
  }
  return null;
}

type Parts = {
  building?: string;
  road?: string;
  subdistrict?: string;
  district?: string;
  province?: string;
  postcode?: string;
};

function parseThaiAddress(text: string): Parts {
  const t = ` ${text} `;
  const grab = (re: RegExp) => t.match(re)?.[1]?.trim();
  const isBkk = /กรุงเทพ|กทม|bangkok/i.test(t);
  return {
    building: grab(/อาคาร\s*([^\s].*?)(?=\s+(?:ชั้น|ห้อง|เลขที่|\d)|$)/),
    road: grab(/(?:ถนน|ถ\.)\s*([^\s]+(?:\s\d+)?)/),
    subdistrict: grab(/(?:แขวง|ตำบล|ต\.)\s*([^\s]+)/),
    district: grab(/(?:เขต|อำเภอ|อ\.)\s*([^\s]+)/),
    province: isBkk ? "กรุงเทพมหานคร" : grab(/(?:จังหวัด|จ\.)\s*([^\s\d]+)/),
    postcode: grab(/\b(\d{5})\b/),
  };
}

let lastNominatim = 0;
async function nominatim(params: Record<string, string>) {
  const wait = lastNominatim + 1100 - Date.now();
  if (wait > 0) await sleep(wait);
  lastNominatim = Date.now();
  const qs = new URLSearchParams({ format: "jsonv2", limit: "1", countrycodes: "th", ...params });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${qs}`, {
    headers: { "User-Agent": UA, "Accept-Language": "th,en" },
  });
  if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
  const rows = (await res.json()) as { lat: string; lon: string }[];
  return rows[0] ? { lat: Number(rows[0].lat), lng: Number(rows[0].lon) } : null;
}

async function google(address: string, key: string) {
  const qs = new URLSearchParams({ address, region: "th", language: "th", key });
  const res = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${qs}`);
  const json = (await res.json()) as {
    status: string;
    results: { geometry: { location: { lat: number; lng: number }; location_type: string } }[];
  };
  if (json.status !== "OK" || !json.results[0]) return null;
  const g = json.results[0].geometry;
  return { ...g.location, precise: g.location_type !== "APPROXIMATE" };
}

async function geocodeOne(o: RawOpening): Promise<GeoEntry> {
  const now = new Date().toISOString();
  const mapUrl = findMapUrl(o);
  if (mapUrl) {
    try {
      const c = await resolveMapLink(mapUrl);
      if (c) return { ...c, precision: "exact", source: "map-link", query: mapUrl, updatedAt: now };
    } catch {
      /* fall through to address lookup */
    }
  }

  const addr = tidy(o.officeAddressLine1);
  const office = tidy(o.officeName);
  const full = [addr || office, "ประเทศไทย"].filter(Boolean).join(" ");

  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (key && (addr || office)) {
    const g = await google(full, key);
    if (g) {
      return {
        lat: g.lat,
        lng: g.lng,
        precision: g.precise ? "exact" : "district",
        source: "google",
        query: full,
        updatedAt: now,
      };
    }
  }

  const p = parseThaiAddress(`${office} ${addr}`);
  const area = [p.subdistrict, p.district, p.province].filter(Boolean).join(" ");

  // District/postcode centre is the anchor used to sanity-check finer matches.
  let anchor: { lat: number; lng: number } | null = null;
  let anchorQuery = "";
  if (area) {
    anchorQuery = area;
    anchor = await nominatim({ q: area });
  }
  if (!anchor && p.district && p.province) {
    anchorQuery = `${p.district} ${p.province}`;
    anchor = await nominatim({ q: anchorQuery });
  }
  if (!anchor && p.postcode) {
    anchorQuery = `postcode ${p.postcode}`;
    anchor = await nominatim({ postalcode: p.postcode });
  }

  // Without a parsed district, keep free-text matches inside greater Bangkok when the
  // text hints at it (BTS/MRT etc.), otherwise "S-Oasis" can land in Pattaya.
  const allText = `${office} ${addr} ${tidy(o.officeAddressLine2)}`;
  const bkkHint = /BTS|MRT|กรุงเทพ|กทม|bangkok|สถานี|ARL|แอร์พอร์ตลิงก์/i.test(allText);
  const bias: Record<string, string> =
    !anchor && bkkHint ? { viewbox: "100.25,14.15,100.95,13.45", bounded: "1" } : {};

  const fine: string[] = [];
  if (p.building) fine.push([p.building, p.province].filter(Boolean).join(" "));
  if (p.road && area) fine.push(`ถนน${p.road} ${area}`);
  for (const q of fine) {
    const c = await nominatim({ q, ...bias });
    if (c && (!anchor || haversineKm(c, anchor) < 6)) {
      return { ...c, precision: "street", source: "nominatim", query: q, updatedAt: now };
    }
  }
  if (anchor) {
    return { ...anchor, precision: "district", source: "nominatim", query: anchorQuery, updatedAt: now };
  }

  // Last resort: free text from each field, e.g. "O-NES Tower", "Rayong".
  const loose = [office, addr, tidy(o.officeAddressLine2)]
    .flatMap((s) => s.split(/[,|]/)) // "S.T. Building, 11th Floor King Chulalongkorn Memorial Hospital, …"
    .map((s) =>
      s
        .replace(/\([^)]*\)/g, " ") // "(BTS Nana)", "(Hybrid working mode …)"
        .replace(/สำนักงานใหญ่|WFH|ไม่ระบุ|ชั้น\s*\S+|ห้อง\s*\S+|\b\d+\s*(?:st|nd|rd|th)?\s*(?:fl|floor)\b\.?/gi, " ")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((s, i, arr) => s.length >= 3 && s.length <= 120 && arr.indexOf(s) === i);
  for (const q of loose) {
    const c = await nominatim({ q, ...bias });
    if (c) return { ...c, precision: "district", source: "nominatim", query: q, updatedAt: now };
  }
  return { lat: null, lng: null, precision: "none", source: "none", query: full, updatedAt: now };
}

/**
 * Geocodes every office in `openings` that is not yet in the cache.
 * Saves after each lookup so an interrupted run keeps its progress.
 */
export async function geocodeMissing(
  openings: RawOpening[],
  cacheFile: string,
  log: (msg: string) => void = () => {},
): Promise<{ added: number; failed: number }> {
  const cache = await readGeoCache(cacheFile);
  const todo = new Map<string, RawOpening>();
  for (const o of openings) {
    const k = locationKey(o);
    if (!cache[k] && !todo.has(k)) todo.set(k, o);
  }
  let added = 0;
  let failed = 0;
  let i = 0;
  for (const [k, o] of todo) {
    i++;
    // Another process (CLI vs dev server) may have filled it meanwhile.
    if ((await readGeoCache(cacheFile))[k]) continue;
    try {
      const entry = await geocodeOne(o);
      // Merge into the latest file contents so concurrent runs don't clobber each other.
      Object.assign(cache, await readGeoCache(cacheFile));
      cache[k] = entry;
      if (entry.precision === "none") failed++;
      else added++;
      log(`[${i}/${todo.size}] ${entry.precision.padEnd(8)} ${o.company.companyNameEn ?? o.company.companyNameTh} — ${entry.query ?? ""}`);
    } catch (err) {
      failed++;
      log(`[${i}/${todo.size}] error    ${o.company.companyNameEn}: ${(err as Error).message}`);
      continue; // not cached, so it is retried next run
    }
    await writeGeoCache(cacheFile, cache);
  }
  return { added, failed };
}
