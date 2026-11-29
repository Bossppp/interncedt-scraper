// Shape of one entry in cedt_openings_raw.json (output of the part-1 scraper).
// Kept free of path aliases so scripts/ can import it with plain Node.

export type RawOpening = {
  openingId: number;
  sessionId: number;
  company: {
    companyId: number;
    companyNameTh: string | null;
    companyNameEn: string | null;
    logoUrl: string | null;
    website: string | null;
    facebook: string | null;
    line: string | null;
  };
  title: string;
  description: string | null;
  quota: number | null;
  openForCooperativeInternship: boolean;
  compensationAmount: number | null;
  compensationType: { compensationTypeId: number; compensationType: string } | null;
  workingCondition: string | null;
  requirements: string | null;
  tags: { tagId: number; tagName: string }[] | null;
  officeName: string | null;
  officeAddressLine1: string | null;
  officeAddressLine2: string | null;
  recruitmentContactChannel: string | null;
  openingDetailContactChannel: string | null;
  startDate: string | null;
  endDate: string | null;
  isPublished: boolean;
  isAcceptingApplication: boolean;
  inStudentDraftCount: number | null;
  isBookmarked: boolean;
};

const MAP_URL_RE =
  /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)[^\s"'<>)\]]*/i;
const ANY_URL_RE = /https?:\/\/[^\s"'<>)\]]+/gi;

export function tidy(s: string | null | undefined): string {
  return (s ?? "")
    .replace(ANY_URL_RE, " ")
    // placeholders left by the company form, e.g. "อาคาร - ชั้น - ห้อง -"
    .replace(/(อาคาร|ชั้น|ห้อง|เลขที่|หมู่ที่|ซอย|ถนน)\s*-(?=\s|$)/g, " ")
    .replace(/[\[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** First Google Maps link the company pasted anywhere in its location fields. */
export function findMapUrl(o: RawOpening): string | null {
  for (const f of [o.officeAddressLine1, o.officeAddressLine2, o.officeName]) {
    const m = f?.match(MAP_URL_RE);
    if (m) return m[0].replace(/[.,]+$/, "");
  }
  return null;
}

/** Stable key for one physical office, used by the geocode cache. */
export function locationKey(o: RawOpening): string {
  const map = findMapUrl(o);
  if (map) return `map:${map}`;
  return `addr:${tidy(o.officeName)}|${tidy(o.officeAddressLine1)}`;
}
