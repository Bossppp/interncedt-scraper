import { cookies } from "next/headers";
import { checkCookie, parseAthenaCookie } from "@/lib/cedt-api";

// Lets a visitor paste their own athena_session so company logos can load.
// The value lives only in an httpOnly cookie in *their* browser; the server never stores it.
const LOGO_COOKIE = "cedt_logo_session";
const MAX_AGE = 12 * 60 * 60;

export async function GET() {
  const jar = await cookies();
  return Response.json({ active: jar.has(LOGO_COOKIE) });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { cookie?: string };
  const value = parseAthenaCookie(body.cookie);
  if (!value || value.length > 4096) {
    return Response.json({ ok: false, error: "รูปแบบ cookie ไม่ถูกต้อง" }, { status: 400 });
  }
  let valid: boolean;
  try {
    valid = await checkCookie(value);
  } catch {
    return Response.json({ ok: false, error: "ติดต่อเว็บ cedtintern ไม่ได้ ลองใหม่อีกครั้ง" }, { status: 502 });
  }
  if (!valid) {
    return Response.json({ ok: false, error: "cookie ใช้ไม่ได้หรือหมดอายุแล้ว ลองล็อกอินใหม่แล้วคัดลอกอีกครั้ง" }, { status: 401 });
  }
  const jar = await cookies();
  jar.set(LOGO_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api",
    maxAge: MAX_AGE,
  });
  return Response.json({ ok: true });
}

export async function DELETE() {
  const jar = await cookies();
  jar.delete({ name: LOGO_COOKIE, path: "/api" });
  return Response.json({ ok: true });
}
