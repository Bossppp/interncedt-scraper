import { connection } from "next/server";
import { loadOpenings } from "@/lib/openings";

// Polled by the page so a new scrape shows up without a reload. Reads the same cache as the page.
export async function GET(request: Request) {
  await connection();
  const data = await loadOpenings();
  const since = new URL(request.url).searchParams.get("version");
  if (since && since === data.version) {
    return Response.json({ version: data.version, unchanged: true });
  }
  return Response.json(data);
}
