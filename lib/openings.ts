import "server-only";
import { readFile, stat } from "node:fs/promises";
import { GEOCACHE_PATH, OPENINGS_JSON_PATH, SITE_BASE } from "./config";
import { geocodeMissing, readGeoCache, type GeoCache } from "./geocode";
import { findMapUrl, locationKey, tidy, type RawOpening } from "./raw";
import type { Opening, OpeningsPayload, WorkType } from "./types";

const WORKDAYS_PER_MONTH = 22;

function salary(o: RawOpening): { text: string; monthly: number | null } {
  const type = o.compensationType?.compensationType ?? null;
  const amt = o.compensationAmount;
  if (type === "ไม่มีค่าตอบแทน") return { text: "ไม่มีค่าตอบแทน", monthly: 0 };
  if (amt == null || amt === 0) return { text: "ไม่ระบุ", monthly: null };
  const n = amt.toLocaleString("th-TH");
  switch (type) {
    case "บาท/วัน":
      return { text: `${n} บาท/วัน`, monthly: amt * WORKDAYS_PER_MONTH };
    case "บาท/เดือน":
      return { text: `${n} บาท/เดือน`, monthly: amt };
    case "บาท (เหมาจ่าย)": {
      // Lump sum over the whole internship; spread across its months.
      const months = monthsBetween(o.startDate, o.endDate) ?? 2;
      return { text: `${n} บาท (เหมาจ่าย)`, monthly: Math.round(amt / months) };
    }
    default:
      return { text: `${n} ${type ?? "บาท"}`, monthly: null };
  }
}

function monthsBetween(a: string | null, b: string | null) {
  if (!a || !b) return null;
  const ms = new Date(b).getTime() - new Date(a).getTime();
  return ms > 0 ? Math.max(1, ms / (30 * 864e5)) : null;
}

function workType(w: string | null): WorkType {
  if (w === "Hybrid" || w === "On-Site" || w === "Work From Home") return w;
  return "ไม่ระบุ";
}

function normalize(o: RawOpening, geo: GeoCache): Opening {
  const s = salary(o);
  const address = tidy(o.officeAddressLine1);
  const officeName = tidy(o.officeName);
  const companyMap = findMapUrl(o);
  const g = geo[locationKey(o)];
  const searchQuery = [address || officeName, o.company.companyNameTh].filter(Boolean).join(" ");
  const mapUrl =
    companyMap ??
    (g?.precision === "exact" && g.lat != null
      ? `https://www.google.com/maps/search/?api=1&query=${g.lat},${g.lng}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(searchQuery)}`);

  return {
    id: o.openingId,
    link: `${SITE_BASE}/opening/${o.openingId}/session/${o.sessionId}`,
    companyNameTh: (o.company.companyNameTh ?? "").trim(),
    companyNameEn: (o.company.companyNameEn ?? "").trim(),
    logoUrl: o.company.logoUrl || null,
    website: o.company.website || null,
    title: o.title.trim(),
    salaryText: s.text,
    salaryMonthly: s.monthly,
    workType: workType(o.workingCondition),
    officeName,
    address,
    locationNote: tidy(o.officeAddressLine2),
    mapUrl,
    hasCompanyMapLink: Boolean(companyMap),
    lat: g?.lat ?? null,
    lng: g?.lng ?? null,
    geoPrecision: g ? g.precision : "pending",
    tags: (o.tags ?? []).map((t) => t.tagName.trim()).filter(Boolean),
    quota: o.quota,
    startDate: o.startDate,
    endDate: o.endDate,
    accepting: o.isAcceptingApplication,
    coop: o.openForCooperativeInternship,
    applicants: o.inStudentDraftCount,
  };
}

// One background geocoding job per server process.
const g = globalThis as unknown as { __geocodeJob?: Promise<unknown> | null };

function kickGeocode(raw: RawOpening[]) {
  if (g.__geocodeJob) return;
  g.__geocodeJob = geocodeMissing(raw, GEOCACHE_PATH, (m) => console.log(`[geocode] ${m}`))
    .catch((e) => console.error("[geocode] failed", e))
    .finally(() => {
      g.__geocodeJob = null;
    });
}

/** Reads the scraper output fresh from disk, so a new scrape shows up on the next request. */
export async function loadOpenings(): Promise<OpeningsPayload> {
  const [rawText, jsonStat, geo, geoStat] = await Promise.all([
    readFile(OPENINGS_JSON_PATH, "utf8"),
    stat(OPENINGS_JSON_PATH),
    readGeoCache(GEOCACHE_PATH),
    stat(GEOCACHE_PATH).catch(() => null),
  ]);
  const raw = (JSON.parse(rawText) as RawOpening[]).filter((o) => o.isPublished !== false);
  const openings = raw.map((o) => normalize(o, geo));
  const pendingGeocode = new Set(raw.filter((o) => !geo[locationKey(o)]).map(locationKey)).size;
  if (pendingGeocode > 0) kickGeocode(raw);

  return {
    openings,
    version: `${jsonStat.mtimeMs}-${geoStat?.mtimeMs ?? 0}`,
    scrapedAt: jsonStat.mtime.toISOString(),
    pendingGeocode,
    source: OPENINGS_JSON_PATH,
  };
}
