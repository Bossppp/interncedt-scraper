import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const LABEL = "com.cedt-intern.scrape";
const HOURS = [0, 6, 12, 18];
const plistPath = path.join(os.homedir(), "Library", "LaunchAgents", `${LABEL}.plist`);
const logPath = path.join(os.homedir(), "Library", "Logs", "cedt-scrape.log");
const projectDir = path.resolve(import.meta.dirname, "..");
const domain = `gui/${process.getuid?.() ?? 501}`;

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function plist(): string {
  const args = [process.execPath, "--no-warnings", "--env-file-if-exists=.env.local", "scripts/scrape.ts"];
  const intervals = HOURS.map(
    (h) => `      <dict><key>Hour</key><integer>${h}</integer><key>Minute</key><integer>0</integer></dict>`,
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
  <dict>
    <key>Label</key><string>${LABEL}</string>
    <key>ProgramArguments</key>
    <array>
${args.map((a) => `      <string>${xml(a)}</string>`).join("\n")}
    </array>
    <key>WorkingDirectory</key><string>${xml(projectDir)}</string>
    <key>StartCalendarInterval</key>
    <array>
${intervals}
    </array>
    <key>StandardOutPath</key><string>${xml(logPath)}</string>
    <key>StandardErrorPath</key><string>${xml(logPath)}</string>
    <key>ProcessType</key><string>Background</string>
  </dict>
</plist>
`;
}

const launchctl = (...a: string[]) => execFileSync("launchctl", a, { stdio: "inherit" });

if (process.platform !== "darwin") {
  console.error("This installer is for macOS (launchd). On Linux use cron: 0 */6 * * * cd <project> && pnpm scrape");
  process.exit(1);
}

switch (process.argv[2]) {
  case "install": {
    if (existsSync(plistPath)) {
      try {
        launchctl("bootout", domain, plistPath);
      } catch {
        /* not loaded */
      }
    }
    mkdirSync(path.dirname(plistPath), { recursive: true });
    mkdirSync(path.dirname(logPath), { recursive: true });
    writeFileSync(plistPath, plist());
    launchctl("bootstrap", domain, plistPath);
    console.log(`installed ${plistPath}\nruns at ${HOURS.map((h) => `${h}:00`).join(", ")} · log: ${logPath}`);
    break;
  }
  case "uninstall": {
    if (!existsSync(plistPath)) {
      console.log("not installed");
      break;
    }
    try {
      launchctl("bootout", domain, plistPath);
    } catch {
      /* not loaded */
    }
    unlinkSync(plistPath);
    console.log("removed");
    break;
  }
  case "run-now":
    launchctl("kickstart", "-p", `${domain}/${LABEL}`);
    console.log(`started — follow with: tail -f "${logPath}"`);
    break;
  case "status":
    launchctl("print", `${domain}/${LABEL}`);
    break;
  default:
    console.log("usage: pnpm schedule install | uninstall | run-now | status");
}
