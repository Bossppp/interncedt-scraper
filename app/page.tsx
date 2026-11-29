import { Suspense } from "react";
import { connection } from "next/server";
import { loadOpenings } from "@/lib/openings";
import { OpeningsBrowser } from "@/components/OpeningsBrowser";

async function Openings() {
  // Read the scraper JSON on every request so a new scrape shows up immediately.
  await connection();
  const result = await loadOpenings().then(
    (data) => ({ data }),
    (err: Error) => ({ err }),
  );
  if ("data" in result) return <OpeningsBrowser initial={result.data} />;
  return (
    <div className="mx-auto max-w-xl px-6 py-24 text-center">
      <h1 className="text-xl font-semibold">อ่านไฟล์ข้อมูลไม่ได้</h1>
      <p className="mt-2 text-sm text-zinc-500">
        ตรวจว่ามี <code>cedt_openings_raw.json</code> หรือกำหนด <code>OPENINGS_JSON_PATH</code> ใน .env.local
      </p>
      <pre className="mt-4 overflow-auto rounded-lg bg-zinc-100 p-3 text-left text-xs dark:bg-zinc-900">
        {result.err.message}
      </pre>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="mx-auto grid w-full max-w-7xl gap-5 px-4 pt-40 sm:grid-cols-2 sm:px-6 xl:grid-cols-3">
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} className="h-80 animate-pulse rounded-2xl bg-zinc-200/60 dark:bg-zinc-800/60" />
      ))}
    </div>
  );
}

export default function Page() {
  return (
    <main className="flex-1">
      <Suspense fallback={<Skeleton />}>
        <Openings />
      </Suspense>
    </main>
  );
}
