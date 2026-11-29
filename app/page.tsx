import { Suspense } from "react";
import { loadOpenings } from "@/lib/openings";
import { OpeningsBrowser } from "@/components/OpeningsBrowser";

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-xl px-6 py-24 text-center">
      <h1 className="text-xl font-semibold">{title}</h1>
      <div className="mt-2 text-sm text-zinc-500">{children}</div>
    </div>
  );
}

async function Openings() {
  // Cached (tag "openings"); the scraper invalidates it via /api/revalidate after each run.
  const result = await loadOpenings().then(
    (data) => ({ data }),
    (err: Error) => ({ err }),
  );
  if ("err" in result) {
    return (
      <Notice title="โหลดข้อมูลไม่สำเร็จ">
        <pre className="mt-4 overflow-auto rounded-lg bg-zinc-100 p-3 text-left text-xs dark:bg-zinc-900">
          {result.err.message}
        </pre>
      </Notice>
    );
  }
  if (!result.data.configured) {
    return (
      <Notice title="ยังไม่ได้ตั้งค่าฐานข้อมูล">
        ใส่ <code>SUPABASE_URL</code> และ <code>SUPABASE_ANON_KEY</code> ใน .env.local (ดู README)
      </Notice>
    );
  }
  if (!result.data.openings.length) {
    return (
      <Notice title="ยังไม่มีข้อมูล">
        รัน <code>pnpm scrape</code> (หรือ <code>pnpm scrape --from-json …</code>) เพื่อเติมข้อมูลครั้งแรก
      </Notice>
    );
  }
  return <OpeningsBrowser initial={result.data} />;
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
