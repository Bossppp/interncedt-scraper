import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import type { Opening, OpeningsPayload, ScrapeStatus, WorkType } from "./types";

export const OPENINGS_TAG = "openings";
const SITE_BASE = "https://cedtintern.cp.eng.chula.ac.th";
const WORK_TYPES = new Set(["Hybrid", "On-Site", "Work From Home"]);

type Row = {
  opening_id: number;
  session_id: number;
  company_name_th: string;
  company_name_en: string;
  logo_url: string | null;
  website: string | null;
  title: string;
  salary_text: string;
  salary_monthly: number | null;
  work_type: string;
  office_name: string;
  address: string;
  location_note: string;
  company_map_url: string | null;
  location_key: string;
  tags: string[];
  quota: number | null;
  start_date: string | null;
  end_date: string | null;
  is_accepting: boolean;
  coop: boolean;
  applicants: number | null;
  is_active: boolean;
  first_seen_at: string;
};
type Geo = { location_key: string; lat: number | null; lng: number | null; precision: Opening["geoPrecision"] };

function db() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function toOpening(r: Row, g: Geo | undefined): Opening {
  const searchQuery = [r.address || r.office_name, r.company_name_th].filter(Boolean).join(" ");
  const mapUrl =
    r.company_map_url ??
    (g?.precision === "exact" && g.lat != null
      ? `https://www.google.com/maps/search/?api=1&query=${g.lat},${g.lng}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(searchQuery)}`);
  return {
    id: r.opening_id,
    link: `${SITE_BASE}/opening/${r.opening_id}/session/${r.session_id}`,
    companyNameTh: r.company_name_th,
    companyNameEn: r.company_name_en,
    logoUrl: r.logo_url,
    website: r.website,
    title: r.title,
    salaryText: r.salary_text,
    salaryMonthly: r.salary_monthly,
    workType: (WORK_TYPES.has(r.work_type) ? r.work_type : "ไม่ระบุ") as WorkType,
    officeName: r.office_name,
    address: r.address,
    locationNote: r.location_note,
    mapUrl,
    hasCompanyMapLink: Boolean(r.company_map_url),
    lat: g?.lat ?? null,
    lng: g?.lng ?? null,
    geoPrecision: g?.precision ?? "none",
    tags: r.tags ?? [],
    quota: r.quota,
    startDate: r.start_date,
    endDate: r.end_date,
    accepting: r.is_accepting,
    coop: r.coop,
    applicants: r.applicants,
    active: r.is_active,
    firstSeenAt: r.first_seen_at,
  };
}

/**
 * Cached until the scraper calls /api/revalidate (or at most an hour, as a fallback
 * when SITE_URL/REVALIDATE_SECRET aren't configured on the scraper side).
 */
export async function loadOpenings(): Promise<OpeningsPayload> {
  "use cache";
  cacheTag(OPENINGS_TAG);
  cacheLife("hours");

  const client = db();
  if (!client) {
    return { openings: [], version: "unconfigured", lastSuccessAt: null, lastRun: null, configured: false };
  }

  const [runs, latestOk] = await Promise.all([
    client.from("scrape_runs").select("status, started_at, finished_at, error").order("started_at", { ascending: false }).limit(1),
    client
      .from("scrape_runs")
      .select("session_id, finished_at")
      .eq("status", "success")
      .order("started_at", { ascending: false })
      .limit(1),
  ]);
  if (runs.error) throw new Error(runs.error.message);
  if (latestOk.error) throw new Error(latestOk.error.message);
  const ok = latestOk.data[0] as { session_id: number; finished_at: string } | undefined;
  const lastRun = (runs.data[0] as ScrapeStatus | undefined) ?? null;

  // Latest internship session only; closed openings are kept so the UI can show them.
  let q = client.from("openings").select("*").order("opening_id");
  if (ok?.session_id) q = q.eq("session_id", ok.session_id);
  const [rows, geos] = await Promise.all([q.limit(2000), client.from("geocodes").select("location_key, lat, lng, precision")]);
  if (rows.error) throw new Error(rows.error.message);
  if (geos.error) throw new Error(geos.error.message);

  const geoByKey = new Map((geos.data as Geo[]).map((g) => [g.location_key, g]));
  const openings = (rows.data as Row[]).map((r) => toOpening(r, geoByKey.get(r.location_key)));

  return {
    openings,
    version: `${lastRun?.started_at ?? ""}|${lastRun?.status ?? ""}|${openings.length}`,
    lastSuccessAt: ok?.finished_at ?? null,
    lastRun,
    configured: true,
  };
}
