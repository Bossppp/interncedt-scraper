"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { Opening, OpeningsPayload, WorkType } from "@/lib/types";
import { CHULA_ENG, distanceKm, type LatLng } from "@/lib/geo-client";
import { OpeningCard } from "./OpeningCard";
import { LogoCookiePanel } from "./LogoCookiePanel";

const WORK_TYPES: WorkType[] = ["Hybrid", "On-Site", "Work From Home", "ไม่ระบุ"];
const RADII = [5, 10, 20, 50] as const;
const POLL_MS = 5 * 60_000; // data only changes every 6 h; focus also triggers a check

export function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
}

/**
 * "New" = first seen in the 3 days before the latest scrape, but not part of the very first
 * import (otherwise everything would be new right after seeding).
 */
function newCutoff(data: OpeningsPayload): number | null {
  if (!data.lastSuccessAt || !data.openings.length) return null;
  const firstImport = Math.min(...data.openings.map((o) => Date.parse(o.firstSeenAt)));
  return Math.max(firstImport + 3_600_000, Date.parse(data.lastSuccessAt) - 3 * 86_400_000);
}
const isNew = (o: Opening, cutoff: number | null) => cutoff != null && Date.parse(o.firstSeenAt) > cutoff;

type Sort = "newest" | "distance" | "salary" | "company" | "popular" | "quota";
type Origin = { point: LatLng; label: string; accuracy?: number };
type LocState = "idle" | "locating" | "denied" | "error";

function useLiveOpenings(initial: OpeningsPayload) {
  const [data, setData] = useState(initial);
  const [justUpdated, setJustUpdated] = useState(false);
  const versionRef = useRef(initial.version);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/openings?version=${encodeURIComponent(versionRef.current)}`, { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as OpeningsPayload | { unchanged: true };
      if ("unchanged" in json) return;
      versionRef.current = json.version;
      setData(json);
      setJustUpdated(true);
      setTimeout(() => setJustUpdated(false), 4000);
    } catch {
      /* offline; try again next tick */
    }
  }, []);

  useEffect(() => {
    // Poll faster while the server is still geocoding new offices.
    const id = setInterval(refresh, POLL_MS);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  return { data, justUpdated };
}

export function OpeningsBrowser({ initial }: { initial: OpeningsPayload }) {
  const { data, justUpdated } = useLiveOpenings(initial);
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query.trim().toLowerCase());
  const [types, setTypes] = useState<Set<WorkType>>(new Set());
  const [paidOnly, setPaidOnly] = useState(false);
  const [openOnly, setOpenOnly] = useState(true);
  const [tag, setTag] = useState<string>("");
  const [sort, setSort] = useState<Sort>("salary");
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [radius, setRadius] = useState<number | null>(null);
  const [locState, setLocState] = useState<LocState>("idle");
  const [logos, setLogos] = useState(false);

  const tagCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of data.openings) for (const t of o.tags) m.set(t, (m.get(t) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [data.openings]);

  const locate = () => {
    if (!("geolocation" in navigator)) {
      setLocState("error");
      return;
    }
    setLocState("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({
          point: { lat: pos.coords.latitude, lng: pos.coords.longitude },
          label: "ตำแหน่งปัจจุบันของคุณ",
          accuracy: pos.coords.accuracy,
        });
        setSort("distance");
        setLocState("idle");
      },
      (err) => setLocState(err.code === err.PERMISSION_DENIED ? "denied" : "error"),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  };

  const useChula = () => {
    setOrigin({ point: CHULA_ENG, label: "คณะวิศวฯ จุฬาฯ" });
    setSort("distance");
    setLocState("idle");
  };

  const rows = useMemo(() => {
    const withDist = data.openings.map((o) => ({
      o,
      d: origin && o.lat != null && o.lng != null ? distanceKm(origin.point, { lat: o.lat, lng: o.lng }) : null,
    }));
    const filtered = withDist.filter(({ o, d }) => {
      if (openOnly && (!o.accepting || !o.active)) return false;
      if (paidOnly && !(o.salaryMonthly && o.salaryMonthly > 0)) return false;
      if (types.size && !types.has(o.workType)) return false;
      if (tag && !o.tags.includes(tag)) return false;
      if (radius != null && (d == null || d > radius)) return false;
      if (q) {
        const hay = `${o.title} ${o.companyNameTh} ${o.companyNameEn} ${o.officeName} ${o.address} ${o.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const nullsLast = (a: number | null, b: number | null, dir: 1 | -1) =>
      a == null && b == null ? 0 : a == null ? 1 : b == null ? -1 : (a - b) * dir;
    filtered.sort((a, b) => {
      switch (sort) {
        case "distance":
          return nullsLast(a.d, b.d, 1);
        case "newest":
          return Date.parse(b.o.firstSeenAt) - Date.parse(a.o.firstSeenAt) || b.o.id - a.o.id;
        case "salary":
          return nullsLast(a.o.salaryMonthly, b.o.salaryMonthly, -1);
        case "popular":
          return nullsLast(a.o.applicants, b.o.applicants, -1);
        case "quota":
          return nullsLast(a.o.quota, b.o.quota, -1);
        case "company":
          return (a.o.companyNameEn || a.o.companyNameTh).localeCompare(b.o.companyNameEn || b.o.companyNameTh);
      }
    });
    return filtered;
  }, [data.openings, origin, openOnly, paidOnly, types, tag, radius, q, sort]);

  const newSince = newCutoff(data);
  const newCount = data.openings.filter((o) => o.active && isNew(o, newSince)).length;
  const located = data.openings.filter((o) => o.lat != null).length;
  const toggleType = (t: WorkType) =>
    setTypes((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-sm font-medium transition ${
      active
        ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
        : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
    }`;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6">
      <header className="flex flex-col gap-2 pt-10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">ที่ฝึกงาน CEDT 2027 สำหรับปี 3</h1>
          <p className="mt-1 text-zinc-500 dark:text-zinc-400">
            {data.openings.filter((o) => o.active).length} ตำแหน่ง
            {data.lastSuccessAt && <> · ดึงข้อมูลล่าสุด {fmtDateTime(data.lastSuccessAt)}</>}
            {newCount > 0 && <> · <span className="font-medium text-rose-600 dark:text-rose-400">ใหม่ {newCount}</span></>}
          </p>
        </div>
        <p
          className={`text-xs transition ${justUpdated ? "text-green-600 dark:text-green-400" : "text-zinc-400"}`}
          aria-live="polite"
        >
          {justUpdated ? "✓ โหลดข้อมูลใหม่แล้ว" : "● อัปเดตอัตโนมัติทุก 6 ชม."}
        </p>
      </header>

      {data.lastRun && (data.lastRun.status === "failed" || data.lastRun.status === "auth_expired") && (
        <p className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          ⚠️ การดึงข้อมูลรอบล่าสุด ({fmtDateTime(data.lastRun.started_at)}){" "}
          {data.lastRun.status === "auth_expired" ? "ล้มเหลวเพราะ cookie ของผู้ดูแลหมดอายุ" : "ล้มเหลว"} —
          ข้อมูลที่เห็นอาจยังไม่ใช่ล่าสุด
        </p>
      )}

      <LogoCookiePanel enabled={logos} onChange={setLogos} />

      {/* Near me */}
      <section className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-900 dark:bg-sky-950/40">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="flex-1">
            <h2 className="font-semibold text-sky-900 dark:text-sky-200">ที่ฝึกงานใกล้ฉัน</h2>
            <p className="text-sm text-sky-800/80 dark:text-sky-300/80">
              {origin
                ? `วัดจาก${origin.label}${origin.accuracy ? ` (แม่นยำ ±${Math.round(origin.accuracy)} ม.)` : ""} · ระยะทางเป็นเส้นตรง, “~” คือพิกัดระดับเขต`
                : locState === "denied"
                  ? "เบราว์เซอร์ไม่อนุญาตให้ใช้ตำแหน่ง — เปิดสิทธิ์ Location ให้เว็บนี้ หรือใช้จุฬาฯ เป็นจุดเริ่ม"
                  : locState === "error"
                    ? "หาตำแหน่งไม่สำเร็จ ลองอีกครั้ง หรือใช้จุฬาฯ เป็นจุดเริ่ม"
                    : `ใช้ตำแหน่งปัจจุบันเพื่อเรียงบริษัทตามระยะทาง (มีพิกัด ${located}/${data.openings.length} ตำแหน่ง)`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={locate}
              disabled={locState === "locating"}
              className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-700 disabled:opacity-60"
            >
              {locState === "locating" ? "กำลังหาตำแหน่ง…" : origin?.accuracy ? "อัปเดตตำแหน่ง" : "ใช้ตำแหน่งของฉัน"}
            </button>
            <button
              onClick={useChula}
              className="rounded-xl border border-sky-300 bg-white px-4 py-2 text-sm font-medium text-sky-800 transition hover:bg-sky-100 dark:border-sky-800 dark:bg-transparent dark:text-sky-200 dark:hover:bg-sky-900"
            >
              เริ่มจากจุฬาฯ
            </button>
            {origin && (
              <>
                <select
                  value={radius ?? ""}
                  onChange={(e) => setRadius(e.target.value ? Number(e.target.value) : null)}
                  className="rounded-xl border border-sky-300 bg-white px-3 py-2 text-sm dark:border-sky-800 dark:bg-zinc-900"
                  aria-label="รัศมี"
                >
                  <option value="">ทุกระยะ</option>
                  {RADII.map((r) => (
                    <option key={r} value={r}>
                      ภายใน {r} กม.
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => {
                    setOrigin(null);
                    setRadius(null);
                    if (sort === "distance") setSort("salary");
                  }}
                  className="px-2 text-sm text-sky-700 underline-offset-2 hover:underline dark:text-sky-300"
                >
                  ล้าง
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Filters */}
      <section className="sticky top-0 z-10 -mx-4 mt-4 border-b border-zinc-200/70 bg-zinc-50/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 dark:border-zinc-800/70 dark:bg-zinc-950/90">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาบริษัท ตำแหน่ง สถานที่ หรือ tag…"
            className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm outline-none focus:border-zinc-400 md:max-w-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
          <div className="flex flex-wrap gap-2">
            {WORK_TYPES.map((t) => (
              <button key={t} onClick={() => toggleType(t)} className={chip(types.has(t))} aria-pressed={types.has(t)}>
                {t}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <label className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
            <input type="checkbox" checked={paidOnly} onChange={(e) => setPaidOnly(e.target.checked)} />
            มีค่าตอบแทน
          </label>
          <label className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
            <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
            เปิดรับสมัครอยู่
          </label>
          <select
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            className="max-w-[14rem] rounded-lg border border-zinc-200 bg-white px-2 py-1.5 dark:border-zinc-700 dark:bg-zinc-900"
            aria-label="Tag"
          >
            <option value="">ทุก tag</option>
            {tagCounts.map(([t, n]) => (
              <option key={t} value={t}>
                {t} ({n})
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
            เรียงตาม
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              className="rounded-lg border border-zinc-200 bg-white px-2 py-1.5 dark:border-zinc-700 dark:bg-zinc-900"
            >
              <option value="distance" disabled={!origin}>
                ใกล้ที่สุด
              </option>
              <option value="salary">ค่าตอบแทนสูงสุด</option>
              <option value="newest">เพิ่มเข้ามาล่าสุด</option>
              <option value="popular">คนสนใจเยอะสุด</option>
              <option value="quota">รับจำนวนมากสุด</option>
              <option value="company">ชื่อบริษัท A–Z</option>
            </select>
          </label>
          <span className="ml-auto text-zinc-500">แสดง {rows.length} ตำแหน่ง</span>
        </div>
      </section>

      {rows.length === 0 ? (
        <p className="py-24 text-center text-zinc-500">ไม่พบตำแหน่งที่ตรงกับตัวกรอง</p>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ o, d }) => (
            <OpeningCard key={o.id} o={o} logos={logos} isNew={isNew(o, newSince)} distance={d} origin={origin?.point ?? null} />
          ))}
        </div>
      )}
    </div>
  );
}

