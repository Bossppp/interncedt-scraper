"use client";

import { useEffect, useRef, useState } from "react";
import type { Opening, WorkType } from "@/lib/types";
import { directionsUrl, formatKm, type LatLng } from "@/lib/geo-client";

const WORK_STYLE: Record<WorkType, string> = {
  Hybrid: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300",
  "On-Site": "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  "Work From Home": "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  ไม่ระบุ: "bg-zinc-100 text-zinc-600 dark:bg-zinc-500/15 dark:text-zinc-400",
};

function fmtDate(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
    year: "2-digit",
    timeZone: "Asia/Bangkok",
  });
}

function Logo({ o, enabled }: { o: Opening; enabled: boolean }) {
  const [broken, setBroken] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // The image may fail before React hydrates and attaches onError.
  useEffect(() => {
    const el = img.current;
    if (el?.complete && el.naturalWidth === 0) setBroken(true);
  }, []);
  const initials = (o.companyNameEn || o.companyNameTh).replace(/^(บริษัท|ธนาคาร)\s*/, "").slice(0, 2).toUpperCase();
  if (!enabled || !o.logoUrl || broken) {
    return (
      <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-zinc-100 text-sm font-semibold text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
        {initials}
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- remote logos from many hosts
    <img
      ref={img}
      src={`/api/logo?url=${encodeURIComponent(o.logoUrl)}`}
      alt=""
      loading="lazy"
      onError={() => setBroken(true)}
      className="size-12 shrink-0 rounded-xl border border-zinc-200 bg-white object-contain p-1 dark:border-zinc-700"
    />
  );
}

export function OpeningCard({
  o,
  isNew,
  logos,
  distance,
  origin,
}: {
  o: Opening;
  isNew: boolean;
  /** Visitor supplied their cedtintern cookie, so /api/logo can fetch logos. */
  logos: boolean;
  distance: number | null;
  origin: LatLng | null;
}) {
  const paid = o.salaryMonthly != null && o.salaryMonthly > 0;
  const start = fmtDate(o.startDate);
  const end = fmtDate(o.endDate);
  const approx = o.geoPrecision === "district";
  const dest = o.lat != null && o.lng != null ? { lat: o.lat, lng: o.lng } : o.address || o.officeName;

  return (
    <article className="group flex flex-col rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900">
      <header className="flex items-start gap-3">
        <Logo key={String(logos)} o={o} enabled={logos} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-zinc-500 dark:text-zinc-400" title={o.companyNameTh}>
            {o.companyNameEn || o.companyNameTh}
          </p>
          {o.companyNameEn && o.companyNameTh && o.companyNameEn !== o.companyNameTh && (
            <p className="truncate text-xs text-zinc-400 dark:text-zinc-500">{o.companyNameTh}</p>
          )}
        </div>
        {distance != null && (
          <span
            className="shrink-0 rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-800 dark:bg-sky-500/15 dark:text-sky-300"
            title={approx ? "ตำแหน่งโดยประมาณ (ระดับเขต/อำเภอ)" : "ระยะทางเป็นเส้นตรง"}
          >
            {approx ? "~" : ""}
            {formatKm(distance)}
          </span>
        )}
      </header>

      <h2 className="mt-4 text-lg font-semibold leading-snug text-zinc-900 dark:text-zinc-50">{o.title}</h2>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span
          className={`rounded-lg px-2.5 py-1 text-sm font-semibold ${
            paid
              ? "bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400"
              : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
          }`}
        >
          💰 {o.salaryText}
          {paid && o.salaryText.includes("วัน") && (
            <span className="ml-1 font-normal opacity-70">≈ {o.salaryMonthly!.toLocaleString("th-TH")}/ด.</span>
          )}
        </span>
        <span className={`rounded-lg px-2.5 py-1 text-sm font-medium ${WORK_STYLE[o.workType]}`}>{o.workType}</span>
        {isNew && (
          <span className="rounded-lg bg-rose-100 px-2.5 py-1 text-sm font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
            ใหม่
          </span>
        )}
        {!o.active ? (
          <span className="rounded-lg bg-red-50 px-2.5 py-1 text-sm font-medium text-red-600 dark:bg-red-500/10 dark:text-red-400">
            ถูกนำออกจากเว็บแล้ว
          </span>
        ) : !o.accepting && (
          <span className="rounded-lg bg-red-50 px-2.5 py-1 text-sm font-medium text-red-600 dark:bg-red-500/10 dark:text-red-400">
            ปิดรับสมัคร
          </span>
        )}
      </div>

      <div className="mt-4 space-y-1 text-sm text-zinc-600 dark:text-zinc-300">
        <p className="flex gap-2">
          <span aria-hidden>📍</span>
          <span className="min-w-0">
            {o.officeName && <span className="font-medium text-zinc-800 dark:text-zinc-100">{o.officeName}</span>}
            {o.officeName && o.address && <br />}
            <span className="line-clamp-2">{o.address || (!o.officeName && "ไม่ระบุที่ตั้ง")}</span>
          </span>
        </p>
        {o.locationNote && (
          <p className="line-clamp-2 pl-6 text-xs text-zinc-500 dark:text-zinc-400" title={o.locationNote}>
            {o.locationNote}
          </p>
        )}
      </div>

      {o.tags.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-1.5">
          {o.tags.slice(0, 6).map((t) => (
            <li key={t} className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              {t}
            </li>
          ))}
          {o.tags.length > 6 && <li className="px-1 text-xs text-zinc-400">+{o.tags.length - 6}</li>}
        </ul>
      )}

      <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800">
        <div>
          <dt className="text-zinc-400">รับ</dt>
          <dd className="font-medium text-zinc-700 dark:text-zinc-200">{o.quota ?? "—"} คน</dd>
        </div>
        <div>
          <dt className="text-zinc-400">ผู้สนใจ</dt>
          <dd className="font-medium text-zinc-700 dark:text-zinc-200">{o.applicants ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-zinc-400">ช่วงฝึก</dt>
          <dd className="font-medium text-zinc-700 dark:text-zinc-200">{start && end ? `${start} – ${end}` : "—"}</dd>
        </div>
      </dl>

      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <a
          href={o.link}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 rounded-xl bg-zinc-900 px-3 py-2 text-center text-sm font-medium text-white transition hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
        >
          ดูรายละเอียด ↗
        </a>
        <a
          href={o.mapUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={o.hasCompanyMapLink ? "ลิงก์แผนที่จากบริษัท" : "ค้นหาที่อยู่บน Google Maps"}
          className="rounded-xl border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          🗺️ แผนที่
        </a>
        {origin && (
          <a
            href={directionsUrl(origin, dest)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl border border-sky-200 px-3 py-2 text-sm font-medium text-sky-700 transition hover:bg-sky-50 dark:border-sky-800 dark:text-sky-300 dark:hover:bg-sky-950"
          >
            🧭 นำทาง
          </a>
        )}
      </div>
    </article>
  );
}
