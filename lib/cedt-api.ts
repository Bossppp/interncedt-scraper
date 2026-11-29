import type { RawOpening } from "./raw.ts";

export const CEDT_BASE = "https://cedtintern.cp.eng.chula.ac.th";
const API = `${CEDT_BASE}/api`;

export class AuthExpiredError extends Error {
  constructor(status: number) {
    super(`cedtintern rejected the cookie (HTTP ${status}) — log in again and update CEDT_COOKIE`);
    this.name = "AuthExpiredError";
  }
}

/** Accepts "athena_session=xxx", "athena_session:xxx", "Cookie: a=b; athena_session=xxx" or just "xxx". */
export function parseAthenaCookie(raw: string | null | undefined): string | null {
  let s = (raw ?? "").trim().replace(/^["']|["']$/g, "");
  if (/^cookie:/i.test(s)) s = s.slice(7).trim();
  const m = s.match(/athena_session\s*[:=]\s*([^;\s]+)/);
  const value = m ? m[1] : s;
  return value && !/[\s;]/.test(value) ? value : null;
}

export function cedtHeaders(cookieValue: string): Record<string, string> {
  return {
    Cookie: `athena_session=${cookieValue}`,
    Accept: "application/json",
    "User-Agent": "Mozilla/5.0 (cedt-intern-viewer)",
    Referer: `${CEDT_BASE}/opening`,
  };
}

async function apiGet<T>(cookie: string, path: string, params?: Record<string, string>): Promise<T> {
  const qs = params ? `?${new URLSearchParams(params)}` : "";
  const res = await fetch(`${API}${path}${qs}`, { headers: cedtHeaders(cookie) });
  // The site answers 409 "Invalid cookie" for expired sessions, 401 when missing.
  if (res.status === 401 || res.status === 409) throw new AuthExpiredError(res.status);
  if (!res.ok) throw new Error(`GET ${path} → HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function checkCookie(cookie: string): Promise<boolean> {
  try {
    await apiGet(cookie, "/auth/me");
    return true;
  } catch (e) {
    if (e instanceof AuthExpiredError) return false;
    throw e;
  }
}

export async function latestSessionId(cookie: string): Promise<number> {
  const sessions = await apiGet<{ sessionId: number }[]>(cookie, "/common/sessions");
  if (!sessions.length) throw new Error("no internship sessions returned");
  return Math.max(...sessions.map((s) => s.sessionId));
}

export async function fetchAllOpenings(cookie: string, sessionId: number, log = console.log): Promise<RawOpening[]> {
  const items: RawOpening[] = [];
  let page = 1;
  let totalPage = 1;
  while (page <= totalPage) {
    const data = await apiGet<{ items: RawOpening[]; meta?: { totalPage?: number; totalItem?: number } }>(
      cookie,
      `/sessions/${sessionId}/openings`,
      { page: String(page), limit: "50", onlyBookmarked: "false", onlyAvailablePositions: "false" },
    );
    items.push(...(data.items ?? []));
    totalPage = Number(data.meta?.totalPage ?? 1);
    log(`page ${page}/${totalPage}: ${items.length}/${data.meta?.totalItem ?? "?"}`);
    page++;
    await new Promise((r) => setTimeout(r, 300)); // be polite
  }
  return items;
}
