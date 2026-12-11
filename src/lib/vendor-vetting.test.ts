import assert from "node:assert/strict";
import { test } from "node:test";
import { ATTESTED, freshProgramDb } from "./program-test-db.ts";
import type { Sql } from "./db.ts";
import { readOpenCall, submitOpenCallPrices } from "./open-calls.ts";
import { cleanVendorSignup, createVendor, updateVendor } from "./vendor-store.ts";
import { VENDOR_TERMS_VERSION } from "./vendor-terms.ts";
import { readVendorProfile } from "./vendor-listing.ts";
import {
  PRICE_BAR,
  aiFindingsFromText,
  comparePrices,
  gradeVendor,
  publicVetting,
  readVettingInputs,
  saveReferences,
  setVendorCheck,
  vettingFor,
  websiteDomain,
  type StoredCheck,
} from "./vendor-vetting.ts";

const line = (item: string, unitPrice: string, publicPrice: string) => ({ item, unitPrice, publicPrice, publicSource: "" });

function stored(...keys: StoredCheck["key"][]): StoredCheck[] {
  return keys.map((key) => ({ key, state: "met", note: "", sourceUrl: "", checkedBy: "staff", checkedAt: "" }));
}

test("prices: too few public prices, one above public, below the bar, and meeting it", () => {
  assert.equal(comparePrices([]).verdict, "none");
  assert.equal(comparePrices([line("a", "9", "10"), line("b", "9", "")]).verdict, "none");
  // A vendor with one product needs only that one public price.
  assert.equal(comparePrices([line("only", "80", "100")]).verdict, "meets");
  assert.equal(comparePrices([line("a", "9", "10"), line("b", "11", "10"), line("c", "8", "10")]).verdict, "above");
  const retail = comparePrices([line("a", "10", "10"), line("b", "20", "20"), line("c", "5", "5")]);
  assert.equal(retail.verdict, "below_bar");
  assert.equal(retail.averageSaving, 0);
  const good = comparePrices([line("a", "9", "10"), line("b", "17", "20"), line("c", "4.50", "5")]);
  assert.equal(good.verdict, "meets");
  assert.ok(good.averageSaving >= PRICE_BAR);
});

test("a vendor at retail is coached to better pricing, never declined", () => {
  const retail = comparePrices([line("a", "10", "10"), line("b", "20", "20"), line("c", "5", "5")]);
  const vetting = gradeVendor({
    termsVersion: VENDOR_TERMS_VERSION,
    stored: stored("identity", "reviews", "references", "insurance"),
    prices: retail,
    references: "",
  });
  assert.equal(vetting.stage, "needs_better_pricing");
  const pricing = vetting.checks.find((check) => check.key === "pricing")!;
  assert.equal(pricing.state, "concern");
  assert.match(pricing.next, /at least 10%/);
  assert.equal(pricing.earned, 0);
  assert.ok(vetting.score < 80);
});

test("vetted only when every check is met and staff spot-checked the public prices", () => {
  const good = comparePrices([line("a", "9", "10"), line("b", "17", "20"), line("c", "4.50", "5")]);
  const waiting = gradeVendor({
    termsVersion: VENDOR_TERMS_VERSION,
    stored: stored("identity", "reviews", "references", "insurance"),
    prices: good,
    references: "",
  });
  assert.equal(waiting.stage, "in_vetting");
  assert.equal(publicVetting(waiting).vetted, false);
  const vetted = gradeVendor({
    termsVersion: VENDOR_TERMS_VERSION,
    stored: stored("identity", "reviews", "references", "insurance", "pricing"),
    prices: good,
    references: "",
  });
  assert.equal(vetted.stage, "vetted");
  assert.equal(vetted.score, 100);
  assert.equal(vetted.grade, "A");
  assert.equal(publicVetting(vetted).vetted, true);
  // An old covenant keeps it from being vetted.
  const old = gradeVendor({ termsVersion: "0.1", stored: stored("identity", "reviews", "references", "insurance", "pricing"), prices: good, references: "" });
  assert.equal(old.stage, "in_vetting");
});

test("insurance can be not applicable; identity cannot", () => {
  const good = comparePrices([line("a", "80", "100")]);
  const checks: StoredCheck[] = [
    ...stored("identity", "reviews", "references", "pricing"),
    { key: "insurance", state: "na", note: "", sourceUrl: "", checkedBy: "", checkedAt: "" },
  ];
  const vetting = gradeVendor({ termsVersion: VENDOR_TERMS_VERSION, stored: checks, prices: good, references: "" });
  assert.equal(vetting.stage, "vetted");
  const bad = gradeVendor({
    termsVersion: VENDOR_TERMS_VERSION,
    stored: [{ key: "identity", state: "na", note: "", sourceUrl: "", checkedBy: "", checkedAt: "" }],
    prices: good,
    references: "",
  });
  assert.equal(bad.checks.find((check) => check.key === "identity")!.state, "missing");
});

test("website domains and the research reply", () => {
  assert.equal(websiteDomain("https://www.wedominateai.com/pricing"), "wedominateai.com");
  assert.equal(websiteDomain("vividdatagroup.com"), "vividdatagroup.com");
  assert.equal(websiteDomain("shop.example.co.uk"), "example.co.uk");
  assert.equal(websiteDomain(""), "");
  const ai = aiFindingsFromText(
    'I searched.\n{"summary":"New company.","identity":"Domain is new.","reviews":"None found.","publicPricing":"$229/mo","concerns":["No reviews"]}',
    [{ title: "Pricing", url: "https://example.com/pricing" }],
  );
  assert.equal(ai.summary, "New company.");
  assert.deepEqual(ai.concerns, ["No reviews"]);
  assert.equal(ai.sources.length, 1);
  const loose = aiFindingsFromText("Nothing structured here.", []);
  assert.equal(loose.summary, "Nothing structured here.");
});

async function vendor(sql: Sql, company: string, email: string) {
  const { id } = await createVendor(
    sql,
    cleanVendorSignup({
      company,
      contactName: "Ann",
      email,
      phone: "912-555-0100",
      categories: ["office-supplies"],
      states: ["GA"],
      nationwide: false,
      insured: "yes",
      agreed: true,
      termsVersion: VENDOR_TERMS_VERSION,
    }),
    { ip: "" },
  );
  return id;
}

test("public prices saved with open-call prices feed the grade; staff checks and references are stored", async () => {
  const sql = await freshProgramDb();
  const id = await vendor(sql, "Hartwell & Sons", "ann@hartwell.example");
  const view = await readOpenCall(sql, "office-supplies", id);
  const items = view.items.slice(0, 3);
  await submitOpenCallPrices(sql, id, {
    categoryId: "office-supplies",
    lines: [
      { itemId: items[0]!.id, unitPrice: "45.00", publicPrice: "$52.00", publicSource: "https://hartwell.example/paper" },
      { itemId: items[1]!.id, unitPrice: "9", publicPrice: "10" },
      { itemId: items[2]!.id, unitPrice: "18", publicPrice: "20" },
    ],
    ...ATTESTED,
  });
  const again = await readOpenCall(sql, "office-supplies", id);
  const first = again.quote!.lines.find((row) => row.itemId === items[0]!.id)!;
  assert.equal(first.publicPrice, "52.00");
  assert.equal(first.publicSource, "https://hartwell.example/paper");

  await setVendorCheck(sql, { vendorId: id, key: "identity", state: "met", note: "In business since 1984", userId: "staff" });
  await assert.rejects(setVendorCheck(sql, { vendorId: id, key: "covenant", state: "met", userId: "staff" }), /not one staff set/);
  await assert.rejects(setVendorCheck(sql, { vendorId: id, key: "reviews", state: "na", userId: "staff" }), /applies to every vendor/);
  await assert.rejects(setVendorCheck(sql, { vendorId: id, key: "reviews", state: "met", sourceUrl: "javascript:x", userId: "staff" }), /https/);
  await saveReferences(sql, id, "Grace Church, Pastor Ann, 912-555-0101");

  const inputs = await readVettingInputs(sql, [id]);
  const vetting = vettingFor({ id, termsVersion: VENDOR_TERMS_VERSION }, inputs);
  assert.equal(vetting.prices.compared, 3);
  assert.equal(vetting.prices.verdict, "meets");
  assert.equal(vetting.checks.find((check) => check.key === "identity")!.state, "met");
  assert.match(vetting.checks.find((check) => check.key === "references")!.status, /calling them/);
  assert.equal(vetting.stage, "in_vetting");

  for (const key of ["reviews", "references", "insurance", "pricing"]) {
    await setVendorCheck(sql, { vendorId: id, key, state: "met", userId: "staff" });
  }
  await updateVendor(sql, id, { status: "approved" }, "staff");
  // Before anything is published, the mark shows without a saving.
  assert.deepEqual((await readVendorProfile(sql, id, { canViewFiles: false }))?.vetting, { vetted: true, averageSaving: 0, compared: 0 });
  // Saving the same prices once approved publishes them; nothing changed, so the spot-check stands.
  const unchanged = await submitOpenCallPrices(sql, id, {
    categoryId: "office-supplies",
    lines: [
      { itemId: items[0]!.id, unitPrice: "45.00", publicPrice: "$52.00", publicSource: "https://hartwell.example/paper" },
      { itemId: items[1]!.id, unitPrice: "9", publicPrice: "10" },
      { itemId: items[2]!.id, unitPrice: "18", publicPrice: "20" },
    ],
    ...ATTESTED,
  });
  assert.equal(unchanged.published, 3);
  const profile = await readVendorProfile(sql, id, { canViewFiles: false });
  assert.equal(profile?.vetting.vetted, true);
  assert.ok((profile?.vetting.averageSaving ?? 0) >= PRICE_BAR);
  // The saving churches see comes from published prices, not quotes still waiting.
  const published = (await readVettingInputs(sql, [id])).published.get(id);
  assert.equal(published?.verdict, "meets");

  // Raising a public price after the spot-check sends the pricing check back to staff.
  await submitOpenCallPrices(sql, id, {
    categoryId: "office-supplies",
    lines: [
      { itemId: items[0]!.id, unitPrice: "45.00", publicPrice: "$520.00", publicSource: "https://hartwell.example/paper" },
      { itemId: items[1]!.id, unitPrice: "9", publicPrice: "10" },
      { itemId: items[2]!.id, unitPrice: "18", publicPrice: "20" },
    ],
    ...ATTESTED,
  });
  const reopened = vettingFor({ id, termsVersion: VENDOR_TERMS_VERSION }, await readVettingInputs(sql, [id]));
  assert.equal(reopened.checks.find((check) => check.key === "pricing")!.state, "missing");
  assert.notEqual(reopened.stage, "vetted");
  assert.equal((await readVendorProfile(sql, id, { canViewFiles: false }))?.vetting.vetted, false);
});

test("a vetted vendor with nothing published shows the mark without a saving", () => {
  const good = comparePrices([line("a", "9", "10"), line("b", "17", "20"), line("c", "4.50", "5")]);
  const vetted = gradeVendor({
    termsVersion: VENDOR_TERMS_VERSION,
    stored: stored("identity", "reviews", "references", "insurance", "pricing"),
    prices: good,
    references: "",
  });
  assert.deepEqual(publicVetting(vetted), { vetted: true, averageSaving: 0, compared: 0 });
  assert.equal(publicVetting(vetted, good).compared, 3);
});
