// Looks up who hosts each vendor's email (Google, Microsoft, or other) and saves it to
// docs/campaigns/vendor-mail-hosts.csv, which vendor-email-sheet.mjs reads.
//
//   node scripts/vendor-mail-hosts.mjs
//
// Why: Google marked unitedundergod.org as a spam sender in November 2026 (ChurchConnect
// docs/outreach/LEARNINGS.md, 2026-11-16 and 2026-11-18). That rating is Google's, so it bites on mail
// delivered INTO Google (Gmail and Google Workspace). A vendor whose mail is hosted by Microsoft or anyone
// else can still be written from the owner's unitedundergod.org address; a Google-hosted vendor should get
// the note from another address. Only domains already checked are skipped, so re-running is cheap.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv, SOURCES, toCsv } from "./vendor-email-sheet.mjs";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "docs", "campaigns");
export const HOSTS_FILE = "vendor-mail-hosts.csv";

export function classifyMx(records) {
  const all = records.join(" ").toLowerCase();
  if (!all) return "none";
  if (/google\.com|googlemail\.com/.test(all)) return "google";
  if (/outlook\.com|office365|microsoft/.test(all)) return "microsoft";
  return "other";
}

export function domainOf(email) {
  const at = (email || "").lastIndexOf("@");
  return at > 0 ? email.slice(at + 1).toLowerCase() : "";
}

async function lookup(domain) {
  const res = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=MX`);
  if (!res.ok) throw new Error(`${domain}: ${res.status}`);
  const body = await res.json();
  return (body.Answer || []).filter((a) => a.type === 15).map((a) => a.data);
}

async function main() {
  const path = join(DIR, HOSTS_FILE);
  const known = new Map(existsSync(path) ? parseCsv(readFileSync(path, "utf8")).map((r) => [r.domain, r]) : []);
  const domains = new Set(
    SOURCES.filter((f) => existsSync(join(DIR, f)))
      .flatMap((f) => parseCsv(readFileSync(join(DIR, f), "utf8")))
      .map((r) => domainOf(r.email))
      .filter(Boolean),
  );
  const today = new Date().toISOString().slice(0, 10);
  for (const domain of domains) {
    if (known.has(domain)) continue;
    try {
      const mx = await lookup(domain);
      known.set(domain, { domain, mail_host: classifyMx(mx), mx: mx.slice(0, 2).join(" "), checked_on: today });
    } catch (err) {
      console.warn(`skipped ${domain}: ${err.message}`);
    }
  }
  const rows = [...known.values()].sort((a, b) => a.domain.localeCompare(b.domain));
  writeFileSync(path, toCsv(rows, ["domain", "mail_host", "mx", "checked_on"]));
  const count = (h) => rows.filter((r) => r.mail_host === h).length;
  console.log(`${HOSTS_FILE}: ${rows.length} domains (${count("google")} Google, ${count("microsoft")} Microsoft, ${count("other")} other, ${count("none")} no mail).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
