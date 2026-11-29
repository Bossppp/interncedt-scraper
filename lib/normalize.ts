import { findMapUrl, locationKey, tidy, type RawOpening } from "./raw.ts";

const WORKDAYS_PER_MONTH = 22;

export type OpeningRow = {
  opening_id: number;
  session_id: number;
  company_id: number | null;
  company_name_th: string;
  company_name_en: string;
  logo_url: string | null;
  website: string | null;
  title: string;
  salary_amount: number | null;
  salary_type: string | null;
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
};

function monthsBetween(a: string | null, b: string | null) {
  if (!a || !b) return null;
  const ms = new Date(b).getTime() - new Date(a).getTime();
  return ms > 0 ? Math.max(1, ms / (30 * 864e5)) : null;
}

export function salary(o: RawOpening): { text: string; monthly: number | null } {
  const type = o.compensationType?.compensationType ?? null;
  const amt = o.compensationAmount;
  if (type === "ไม่มีค่าตอบแทน") return { text: "ไม่มีค่าตอบแทน", monthly: 0 };
  if (amt == null || amt === 0) return { text: "ไม่ระบุ", monthly: null };
  const n = amt.toLocaleString("en-US");
  if (type?.includes("วัน")) return { text: `${n} บาท/วัน`, monthly: amt * WORKDAYS_PER_MONTH };
  if (type?.includes("ชั่วโมง")) return { text: `${n} บาท/ชม.`, monthly: amt * 8 * WORKDAYS_PER_MONTH };
  if (type?.includes("เดือน")) return { text: `${n} บาท/เดือน`, monthly: amt };
  if (type?.includes("เหมา")) {
    // Lump sum over the whole internship; spread across its months.
    const months = monthsBetween(o.startDate, o.endDate) ?? 2;
    return { text: `${n} บาท (เหมาจ่าย)`, monthly: Math.round(amt / months) };
  }
  return { text: `${n} ${type ?? "บาท"}`, monthly: null };
}

export function workType(w: string | null): string {
  const k = (w ?? "").toLowerCase().replace(/[-\s]/g, "");
  if (k.includes("hybrid")) return "Hybrid";
  if (k.includes("wfh") || k.includes("workfromhome") || k.includes("remote")) return "Work From Home";
  if (k.includes("onsite")) return "On-Site";
  return "ไม่ระบุ";
}

export function toRow(o: RawOpening): OpeningRow {
  const s = salary(o);
  return {
    opening_id: o.openingId,
    session_id: o.sessionId,
    company_id: o.company?.companyId ?? null,
    company_name_th: (o.company?.companyNameTh ?? "").trim(),
    company_name_en: (o.company?.companyNameEn ?? "").trim(),
    logo_url: o.company?.logoUrl || null,
    website: o.company?.website || null,
    title: (o.title ?? "").trim(),
    salary_amount: o.compensationAmount,
    salary_type: o.compensationType?.compensationType ?? null,
    salary_text: s.text,
    salary_monthly: s.monthly == null ? null : Math.round(s.monthly),
    work_type: workType(o.workingCondition),
    office_name: tidy(o.officeName),
    address: tidy(o.officeAddressLine1),
    location_note: tidy(o.officeAddressLine2),
    company_map_url: findMapUrl(o),
    location_key: locationKey(o),
    tags: (o.tags ?? []).map((t) => t.tagName.trim()).filter(Boolean),
    quota: o.quota,
    start_date: o.startDate,
    end_date: o.endDate,
    is_accepting: o.isAcceptingApplication,
    coop: o.openForCooperativeInternship,
    applicants: o.inStudentDraftCount,
  };
}
