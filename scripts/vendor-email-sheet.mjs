// Builds docs/campaigns/vendor-emails.csv: one filled-in note per vendor contact, ready to send by hand.
//
//   node scripts/vendor-email-sheet.mjs
//
// Reads the contact lists in docs/campaigns (vendor-prospects.csv, ga-copier-dealers.csv, copier-lessors.csv),
// writes one row per company and catalog, and keeps the campaign_status already recorded in vendor-emails.csv,
// so re-running after adding contacts never loses a "sent" mark. Nothing here sends mail.
//
// The words follow docs/campaigns/catalog-outreach.md (Email 1 to vendors, Email 3 to leasing companies).
// Licensed lines (insurance, lending, benefits, payroll and tax, audit) pay no fee under the Vendor Terms and
// have no sign-up path yet, so their rows are held, not drafted.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(ROOT, "docs", "campaigns");
export const SOURCES = ["vendor-prospects.csv", "ga-copier-dealers.csv", "copier-lessors.csv"];
export const OUT = "vendor-emails.csv";
export const COLUMNS = ["to", "phone", "contact_page", "company", "catalog", "subject", "body", "how", "mail_host", "campaign_status"];
// Who hosts each recipient's mail, from scripts/vendor-mail-hosts.mjs. "google" means send from an address other
// than unitedundergod.org: Google rates that domain as a spam sender (ChurchConnect docs/outreach/LEARNINGS.md).
export const HOSTS = "vendor-mail-hosts.csv";
const SITE = "https://www.unitedundergod.org";

// Subcategories whose providers must be licensed (src/data/church-spend.json "requires": licensed).
export const LICENSED_SUBCATEGORIES = new Set([
  "church-coverage",
  "vehicle-insurance",
  "payroll-and-tax",
  "audit-tax",
  "banking",
  "health-benefits",
  "retirement",
]);
const LICENSED_CATALOGS = new Set(["insurance"]);

// How a catalog reads in the middle of a sentence ("Would X like to sell ___ to them?").
const PHRASES = {
  "bible-study": "Bibles and Bible study materials",
  seasonal: "Christmas, Easter, and church-year supplies",
  "children-youth": "children's and youth ministry supplies",
  "outreach-missions": "outreach and missions supplies",
  "energy": "energy-saving products and services",
  "janitorial-service": "janitorial service",
  "copier-leasing": "copier leases",
};

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows.filter((r) => r.length > 1 || r[0] !== "");
  return (body ?? []).map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

function csvCell(value) {
  const s = String(value ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows, columns = COLUMNS) {
  return [columns.join(","), ...rows.map((r) => columns.map((c) => csvCell(r[c])).join(","))].join("\n") + "\n";
}

function catalogs() {
  const data = JSON.parse(readFileSync(join(ROOT, "src", "data", "church-spend.json"), "utf8"));
  const list = Array.isArray(data) ? data : data.categories;
  return new Map(list.map((c) => [c.id, c]));
}

export function catalogPhrase(id, name) {
  if (PHRASES[id]) return PHRASES[id];
  if (!name) return id.replace(/-/g, " ");
  return name.charAt(0).toLowerCase() + name.slice(1);
}

/** The subcategory a row names, from a leading "[id]" in its notes, if any. */
export function subcategoryOf(row) {
  const m = /^\[([a-z0-9-]+)\]/.exec(row.notes || "");
  return m ? m[1] : "";
}

export function isLicensed(row) {
  if (LICENSED_CATALOGS.has(row.category)) return true;
  if (LICENSED_SUBCATEGORIES.has(subcategoryOf(row))) return true;
  // An insurer listed under transportation is selling vehicle insurance.
  return row.category === "transportation" && /insur/i.test(`${row.company} ${row.notes}`);
}

function greeting(row) {
  const first = (row.contact_name || "").split(/\s+/)[0];
  return first ? `Hi ${first},` : `Hello ${row.company} team,`;
}

const SIGNATURE = `Thank you,
Lincoln Nunnally
United Under God · 703 Green Street, Vidalia, GA 30474
If you'd rather not hear from us, reply "no thanks" and we won't write again.`;

export function vendorNote(row, phrase) {
  return {
    subject: "Your best prices, in front of churches and ministries",
    body: `${greeting(row)}

I'm Lincoln Nunnally with United Under God. We keep free buying catalogs for churches, charities, and Christian organizations, so they can find what they need at a fair price without running their own bids.

Would ${row.company} like to sell ${phrase} to them? Here's where to enter your best prices: ${SITE}/buying/prices/${row.category}

There's no single winner. Every approved vendor is listed side by side and buyers choose, some on price, some on a family-owned or local company. We're inviting your competitors too, so lead with your best price. Our church directory lists more than 340,000 churches, and the catalogs are open to all of them. Listing is free; we receive 10% only on sales made through the program.

Our aim is simple: make buying easier for these organizations and give them the product of their choice.

${SIGNATURE}`,
  };
}

export function lessorNote(row) {
  return {
    subject: "Month-to-month end of term on church copier leases",
    body: `${greeting(row)}

I'm Lincoln Nunnally with United Under God. We run a buying program for churches with published copier prices: a church sees the price, the per-page rates and its monthly payment before it calls a dealer, and the dealer only schedules delivery and completes the lease.

The program has one lease term that matters most to churches: when the term ends, the lease goes month to month at the same payment, with no automatic renewal and no penalty for keeping the copier longer. Several leasing companies already go month to month on their standard form; we'd like it on every program lease, without a renewal for a further year or a notice deadline a church can miss.

Would ${row.company} agree to that on every lease that carries our program reference, so dealers don't have to arrange it one lease at a time? It's a one-page agreement, and I'd be glad to send it. It would also help to publish your rate factors beside the prices, so churches see a real monthly payment: ${SITE}/buying/printing-copiers

${SIGNATURE}`,
  };
}

export function howToReach(row) {
  if (row.email) return "email";
  if (row.phone || row.contact_page) return "call or contact form";
  return "find a contact first";
}

/** One note per company per catalog; the first contact with an email wins. */
export function buildRows(sourceRows, catalogMap, previous = [], hosts = new Map()) {
  const status = new Map(previous.map((r) => [`${r.catalog}|${r.company.toLowerCase()}`, r.campaign_status]));
  const byKey = new Map();
  for (const row of sourceRows) {
    if (!row.company || !row.category) continue;
    const key = `${row.category}|${row.company.toLowerCase()}`;
    const seen = byKey.get(key);
    if (seen && (seen.email || !row.email)) continue;
    byKey.set(key, row);
  }
  const out = [];
  for (const [key, row] of byKey) {
    const licensed = isLicensed(row);
    const note = licensed
      ? { subject: "", body: "" }
      : row.category === "copier-leasing"
        ? lessorNote(row)
        : vendorNote(row, catalogPhrase(row.category, catalogMap.get(row.category)?.name));
    out.push({
      to: row.email,
      phone: row.phone,
      contact_page: row.contact_page || row.source_url,
      company: row.company,
      catalog: row.category,
      subject: note.subject,
      body: note.body,
      how: licensed ? "hold: licensed line, no sign-up path yet" : howToReach(row),
      mail_host: row.email ? hosts.get(row.email.slice(row.email.lastIndexOf("@") + 1).toLowerCase()) || "" : "",
      campaign_status: status.get(key) || "not_sent",
    });
  }
  return oneNotePerCompany(out);
}

/**
 * A company listed under two catalogs (or one inbox shared by both) gets one note, not two: the later row keeps its
 * contact details but no body, and says which catalog's note to send instead. Add the second link to that note.
 */
export function oneNotePerCompany(rows) {
  const first = new Map();
  for (const row of rows) {
    if (!row.body) continue;
    const keys = [`c:${row.company.toLowerCase()}`, row.to ? `e:${row.to.toLowerCase()}` : ""].filter(Boolean);
    const earlier = keys.map((k) => first.get(k)).find(Boolean);
    if (earlier) {
      row.subject = "";
      row.body = "";
      row.how = `same company as the ${earlier.catalog} note: send that one, adding ${SITE}/buying/prices/${row.catalog}`;
      continue;
    }
    for (const k of keys) first.set(k, row);
  }
  return rows;
}

function main() {
  const sourceRows = SOURCES.filter((f) => existsSync(join(DIR, f))).flatMap((f) =>
    parseCsv(readFileSync(join(DIR, f), "utf8")),
  );
  const outPath = join(DIR, OUT);
  const previous = existsSync(outPath) ? parseCsv(readFileSync(outPath, "utf8")) : [];
  const hostsPath = join(DIR, HOSTS);
  const hosts = new Map(
    existsSync(hostsPath) ? parseCsv(readFileSync(hostsPath, "utf8")).map((r) => [r.domain, r.mail_host]) : [],
  );
  const rows = buildRows(sourceRows, catalogs(), previous, hosts);
  writeFileSync(outPath, toCsv(rows));
  const by = (h) => rows.filter((r) => r.how === h).length;
  console.log(
    `${OUT}: ${rows.length} notes (${by("email")} by email, ${by("call or contact form")} by phone or form, ` +
      `${rows.filter((r) => r.how.startsWith("hold")).length} held, ${by("find a contact first")} need a contact; ` +
      `${rows.filter((r) => r.mail_host === "google").length} emails go to Google-hosted mail).`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
