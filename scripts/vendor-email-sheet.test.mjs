import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { buildRows, isLicensed, parseCsv, SOURCES, toCsv } from "./vendor-email-sheet.mjs";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "docs", "campaigns");
const catalogs = new Map([["office-supplies", { name: "Office supplies and paper" }]]);

test("csv round-trips quotes, commas and line breaks", () => {
  const rows = [{ a: 'say "hi", then\nleave', b: "plain" }];
  assert.deepEqual(parseCsv(toCsv(rows, ["a", "b"])), rows);
});

test("one note per company per catalog, and a recorded 'sent' is kept", () => {
  const src = [
    { category: "office-supplies", company: "Acme", email: "", phone: "555" },
    { category: "office-supplies", company: "ACME", email: "sales@acme.example", contact_name: "Pat Lee" },
  ];
  const rows = buildRows(src, catalogs, [{ catalog: "office-supplies", company: "Acme", campaign_status: "sent" }]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].to, "sales@acme.example");
  assert.equal(rows[0].campaign_status, "sent");
  assert.match(rows[0].body, /^Hi Pat,/);
  assert.match(rows[0].body, /sell office supplies and paper to them/);
  assert.match(rows[0].body, /\/buying\/prices\/office-supplies/);
  assert.match(rows[0].body, /reply "no thanks"/);
  assert.match(rows[0].body, /703 Green Street/);
});

test("licensed lines are held, never promised a fee", () => {
  assert.equal(isLicensed({ category: "insurance" }), true);
  assert.equal(isLicensed({ category: "financial-services", notes: "[banking] church loans" }), true);
  assert.equal(isLicensed({ category: "financial-services", notes: "[giving] online giving" }), false);
  assert.equal(isLicensed({ category: "transportation", company: "Brotherhood Mutual Insurance" }), true);
  const [row] = buildRows([{ category: "insurance", company: "X Mutual", email: "a@x.example" }], catalogs);
  assert.equal(row.body, "");
  assert.match(row.how, /^hold/);
});

test("the committed sheet is what the script builds from the committed lists", () => {
  const src = SOURCES.flatMap((f) => {
    try {
      return parseCsv(readFileSync(join(DIR, f), "utf8"));
    } catch {
      return [];
    }
  });
  const committed = parseCsv(readFileSync(join(DIR, "vendor-emails.csv"), "utf8"));
  const rebuilt = buildRows(src, new Map(), committed);
  assert.deepEqual(
    rebuilt.map((r) => `${r.catalog}|${r.company}|${r.to}`).sort(),
    committed.map((r) => `${r.catalog}|${r.company}|${r.to}`).sort(),
    "run: node scripts/vendor-email-sheet.mjs",
  );
});

test("each email row says who hosts the recipient's mail", () => {
  const hosts = new Map([["acme.example", "google"]]);
  const [row] = buildRows([{ category: "office-supplies", company: "Acme", email: "Sales@ACME.example" }], catalogs, [], hosts);
  assert.equal(row.mail_host, "google");
});

test("a company in two catalogs gets one note", () => {
  const rows = buildRows(
    [
      { category: "office-supplies", company: "Gaspard", email: "sales@gaspard.example" },
      { category: "furniture", company: "Gaspard", email: "sales@gaspard.example" },
    ],
    catalogs,
  );
  assert.equal(rows.filter((r) => r.body).length, 1);
  assert.match(rows[1].how, /^same company as the office-supplies note/);
  assert.match(rows[1].how, /\/buying\/prices\/furniture/);
});
