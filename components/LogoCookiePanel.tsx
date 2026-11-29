"use client";

import { useEffect, useState } from "react";

type Props = { enabled: boolean; onChange: (on: boolean) => void };

/**
 * Optional: visitors paste their own cedtintern cookie to see company logos.
 * The value goes into an httpOnly cookie in their browser only.
 */
export function LogoCookiePanel({ enabled, onChange }: Props) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/logo-session")
      .then((r) => r.json())
      .then((j: { active: boolean }) => onChange(j.active))
      .catch(() => {});
  }, [onChange]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/logo-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cookie: value }),
      });
      const j = (await res.json()) as { ok: boolean; error?: string };
      if (j.ok) {
        setValue("");
        onChange(true);
      } else setError(j.error ?? "ไม่สำเร็จ");
    } catch {
      setError("ไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    await fetch("/api/logo-session", { method: "DELETE" }).catch(() => {});
    onChange(false);
  };

  if (enabled) {
    return (
      <p className="mb-3 text-right text-xs text-zinc-500">
        กำลังแสดงโลโก้ด้วย cookie ของคุณ ·{" "}
        <button onClick={clear} className="underline underline-offset-2 hover:text-zinc-800 dark:hover:text-zinc-200">
          ลบ cookie
        </button>
      </p>
    );
  }

  return (
    <details className="group mb-4 rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-sm dark:border-zinc-800 dark:bg-zinc-900">
      <summary className="cursor-pointer select-none font-medium text-zinc-700 dark:text-zinc-200">
        อยากเห็นโลโก้บริษัท? ใส่ cookie จากเว็บ cedtintern
      </summary>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-zinc-600 dark:text-zinc-400">
        <li>
          ล็อกอิน{" "}
          <a
            href="https://cedtintern.cp.eng.chula.ac.th/opening"
            target="_blank"
            rel="noopener noreferrer"
            className="text-sky-700 underline underline-offset-2 dark:text-sky-400"
          >
            cedtintern.cp.eng.chula.ac.th
          </a>
        </li>
        <li>
          เปิด DevTools (F12) → Application → Cookies → คัดลอกค่าของ <code>athena_session</code>
        </li>
        <li>วางด้านล่าง</li>
      </ol>
      <form onSubmit={save} className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="athena_session=… หรือแค่ค่า cookie"
          className="flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950"
        />
        <button
          disabled={busy || !value.trim()}
          className="rounded-xl bg-zinc-900 px-4 py-2 font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
        >
          {busy ? "กำลังตรวจ…" : "แสดงโลโก้"}
        </button>
      </form>
      {error && <p className="mt-2 text-red-600 dark:text-red-400">{error}</p>}
      <p className="mt-2 text-xs text-zinc-400">
        cookie เก็บอยู่ในเบราว์เซอร์ของคุณเท่านั้น (หมดอายุใน 12 ชม.) เว็บนี้ใช้มันดึงรูปโลโก้อย่างเดียว ไม่บันทึกไว้ที่ server
      </p>
    </details>
  );
}
