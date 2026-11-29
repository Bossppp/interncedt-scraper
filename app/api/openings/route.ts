import { connection } from "next/server";
import { loadOpenings } from "@/lib/openings";

// Polled by the page so a new scrape (or finished geocoding) appears without a reload.
export async function GET(request: Request) {
  await connection();
  const data = await loadOpenings();
  const since = new URL(request.url).searchParams.get("version");
  if (since && since === data.version) {
    return Response.json({ version: data.version, unchanged: true });
  }
  return Response.json(data);
}
