import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { OPENINGS_TAG } from "@/lib/openings";

// Called by scripts/scrape.ts after each run so the site shows the new data right away.
export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET ?? "";
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const ok =
    secret.length >= 16 &&
    given.length === secret.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(secret));
  if (!ok) return Response.json({ revalidated: false }, { status: 401 });

  revalidateTag(OPENINGS_TAG, { expire: 0 });
  return Response.json({ revalidated: true });
}
