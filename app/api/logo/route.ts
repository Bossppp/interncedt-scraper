import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import { SITE_BASE } from "@/lib/config";

// Company logos on cedtintern need the login cookie, so the browser can't load them directly.
// This proxies them with ATHENA_SESSION (same cookie as the scraper) and caches them on disk.
const LOGO_PREFIX = `${SITE_BASE}/api/common/files/company/logo/`;
const CACHE_DIR = path.join(process.cwd(), "data", "logos");

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url).searchParams.get("url") ?? "";
  if (!url.startsWith(LOGO_PREFIX)) return new Response("bad url", { status: 400 });

  const file = path.join(CACHE_DIR, createHash("sha1").update(url).digest("hex"));
  try {
    const [body, type] = await Promise.all([readFile(file), readFile(`${file}.type`, "utf8")]);
    return new Response(body, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=604800" } });
  } catch {
    /* not cached yet */
  }

  const session = process.env.ATHENA_SESSION;
  if (!session) return new Response("no session cookie configured", { status: 404 });

  const res = await fetch(url, { headers: { Cookie: `athena_session=${session}` } });
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !type.startsWith("image/")) return new Response("logo unavailable", { status: 404 });

  const body = Buffer.from(await res.arrayBuffer());
  await mkdir(CACHE_DIR, { recursive: true });
  await Promise.all([writeFile(file, body), writeFile(`${file}.type`, type)]);
  return new Response(body, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=604800" } });
}
