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
  geoPrecision: "exact" | "street" | "district" | "none" | "pending";
  tags: string[];
  quota: number | null;
  startDate: string | null;
  endDate: string | null;
  accepting: boolean;
  coop: boolean;
  applicants: number | null;
};

export type OpeningsPayload = {
  openings: Opening[];
  /** mtime of the scraper JSON + geocache, used to detect a new scrape. */
  version: string;
  scrapedAt: string;
  pendingGeocode: number;
  source: string;
};
