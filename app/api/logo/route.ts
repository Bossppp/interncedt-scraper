import { cookies } from "next/headers";
import { CEDT_BASE, cedtHeaders } from "@/lib/cedt-api";

// Proxies a company logo using the visitor's own athena_session (set via /api/logo-session).
// Only logo URLs on cedtintern are allowed, so this can't be used as an open proxy.
const LOGO_PREFIX = `${CEDT_BASE}/api/common/files/company/logo/`;
const LOGO_COOKIE = "cedt_logo_session";

export async function GET(request: Request) {
  const url = new URL(request.url).searchParams.get("url") ?? "";
  if (!url.startsWith(LOGO_PREFIX) || url.includes("..")) return new Response("bad url", { status: 400 });

  const session = (await cookies()).get(LOGO_COOKIE)?.value;
  if (!session) return new Response("no session", { status: 401 });

  const res = await fetch(url, { headers: cedtHeaders(session) });
  if (res.status === 401 || res.status === 409) return new Response("session expired", { status: 401 });
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || !type.startsWith("image/")) return new Response("logo unavailable", { status: 404 });

  return new Response(res.body, {
    headers: {
      "Content-Type": type,
      // Per-visitor (depends on their cookie), so only the browser may cache it.
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      // An SVG opened directly must not run scripts on this origin.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
