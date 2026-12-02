import { execFile } from "node:child_process";

export type Alert = {
  title: string;
  message: string;
  level: "info" | "warn" | "error";
  /** Extra lines, e.g. the list of new openings. */
  fields?: { name: string; value: string }[];
};

const COLORS = { info: 0x22c55e, warn: 0xf59e0b, error: 0xef4444 };

export async function notify(a: Alert, log: (m: string) => void = console.log): Promise<void> {
  if (process.platform === "darwin") {
    const esc = (s: string) => s.replace(/["\\]/g, "\\$&");
    execFile("osascript", ["-e", `display notification "${esc(a.message)}" with title "${esc(a.title)}"`]);
  }

  const url = process.env.DISCORD_WEBHOOK_URL;
  if (!url) return;
  const site = process.env.SITE_URL;
  const body = {
    username: "CEDT Intern Scraper",
    // Pings @here only for problems you need to act on.
    content: a.level === "info" ? undefined : "@here",
    allowed_mentions: { parse: a.level === "info" ? [] : ["everyone"] },
    embeds: [
      {
        title: a.title.slice(0, 256),
        description: a.message.slice(0, 4000),
        color: COLORS[a.level],
        url: site || undefined,
        // Discord allows at most 25 fields, 1024 chars each.
        fields: (a.fields ?? []).slice(0, 25).map((f) => ({
          name: f.name.slice(0, 256),
          value: f.value.slice(0, 1024),
        })),
        timestamp: new Date().toISOString(),
      },
    ],
  };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) log(`discord webhook: HTTP ${res.status}`);
  } catch (e) {
    log(`discord webhook failed: ${(e as Error).message}`);
  }
}
