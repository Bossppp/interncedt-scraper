export type WorkType = "Hybrid" | "On-Site" | "Work From Home" | "ไม่ระบุ";

export type Opening = {
  id: number;
  link: string;
  companyNameTh: string;
  companyNameEn: string;
  logoUrl: string | null;
  website: string | null;
  title: string;
  /** e.g. "500 บาท/วัน", "ไม่มีค่าตอบแทน", "ไม่ระบุ" */
  salaryText: string;
  /** Rough monthly figure for sorting (บาท/วัน × 22). null = unknown. */
  salaryMonthly: number | null;
  workType: WorkType;
  officeName: string;
  address: string;
  locationNote: string;
  /** Link the company pasted, else a Google Maps search for the address. */
  mapUrl: string;
  hasCompanyMapLink: boolean;
  lat: number | null;
  lng: number | null;
  geoPrecision: "exact" | "street" | "district" | "none";
  tags: string[];
  quota: number | null;
  startDate: string | null;
  endDate: string | null;
  accepting: boolean;
  coop: boolean;
  applicants: number | null;
  /** false once the opening disappeared from cedtintern. */
  active: boolean;
  firstSeenAt: string;
};

export type ScrapeStatus = {
  status: "running" | "success" | "failed" | "auth_expired";
  started_at: string;
  finished_at: string | null;
  error: string | null;
};

export type OpeningsPayload = {
  openings: Opening[];
  /** Changes whenever a new scrape run lands; the page polls for it. */
  version: string;
  lastSuccessAt: string | null;
  lastRun: ScrapeStatus | null;
  /** false when SUPABASE_URL / SUPABASE_ANON_KEY are missing. */
  configured: boolean;
};
