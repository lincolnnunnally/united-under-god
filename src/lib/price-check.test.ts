import assert from "node:assert/strict";
import { test } from "node:test";
import type { Sql } from "./db.ts";
import { createNeed, readNeedsDesk } from "./church-needs.ts";
import { PROGRAM_MIGRATIONS, freshProgramDb } from "./program-test-db.ts";
import type { PublicBookEntry } from "./source-store.ts";
import {
  PRICE_CHECK_IP_LIMIT,
  agreementText,
  checkCategories,
  checkItem,
  cleanPriceCheck,
  compareLine,
  createPriceCheck,
  linkLineToNeed,
  modelTokens,
  needInputForLine,
  priceCheckEmail,
  priceCheckLinkPath,
  priceCheckNotice,
  readPriceCheckByToken,
  readPriceChecksDesk,
  sharingPromise,
  summarize,
  viewForViewer,
  type CompareLine,
  type PriceCheckInput,
} from "./price-check.ts";

const SITE = "https://www.unitedundergod.org";

function entry(overrides: Partial<PublicBookEntry> = {}): PublicBookEntry {
  return {
    id: crypto.randomUUID(),
    title: "Copy paper, letter, 10 reams",
    vendorName: "Altamaha Office Supply",
    unitPrice: "42.00",
    unit: "case",
    quantity: "",
    notes: "",
    category: "office-supplies",
    catalogItem: "copy-paper-letter",
    publishedAt: "2026-12-01T00:00:00.000Z",
    covenant: true,
    priceStatus: "current",
    referenceCode: "UUG-2026-0001",
    goodThrough: "2027-11-30",
    priceContact: {
      name: "Pat Owner",
      title: "President",
      email: "pat@vendor.example",
      phone: "(404) 555-0199",
    },
    vendorId: "v1",
    vendorEmail: "pat@vendor.example",
    ...overrides,
  } as PublicBookEntry;
}

function line(overrides: Partial<CompareLine> = {}): CompareLine {
  return {
    category: "office-supplies",
    catalogItem: "copy-paper-letter",
    description: "Copy paper, letter",
    unit: "case",
    unitPrice: "55.00",
    quantity: "",
    frequency: "",
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// What can be checked, and model numbers
// ---------------------------------------------------------------------------

test("only catalog items and service contracts can be checked, never projects or introductions", () => {
  const items = checkCategories().flatMap((category) => category.items);
  assert.ok(items.length > 100);
  assert.ok(checkItem("copy-paper-letter"));
  assert.ok(checkItem("copier-lease"), "a recurring contract can be checked");
  assert.equal(checkItem("website"), undefined, "a referral item is not");
  assert.equal(checkItem("leak-detection"), undefined, "a quoted project is not");
  assert.ok(
    !checkCategories().some((category) => category.id === "insurance"),
    "a licensed category is not",
  );
});

test("toner and copiers are compared by model; paper is not", () => {
  assert.equal(checkItem("toner-cartridge")?.byModel, true);
  assert.equal(checkItem("copier-purchase")?.byModel, true);
  assert.equal(checkItem("drum-unit")?.byModel, true);
  assert.equal(checkItem("copy-paper-letter")?.byModel, false);
  assert.equal(checkItem("copier-lease")?.byModel, false);
});

test("model numbers are read the way people write them", () => {
  assert.ok(modelTokens("HP 58A black").includes("58A"));
  assert.ok(!modelTokens("HP 58A black").includes("BLACK"));
  assert.ok(modelTokens("Brother TN-760").includes("TN760"));
  assert.ok(
    modelTokens("Brother TN 760").includes("TN760"),
    "a space and a hyphen are the same model",
  );
  assert.ok(modelTokens("HP CF258A toner").includes("CF258A"));
  assert.deepEqual(modelTokens("black toner for the office"), [], "no digit, no model");
});

// ---------------------------------------------------------------------------
// Comparing a line with the buying book
// ---------------------------------------------------------------------------

test("paying more than a program price shows the saving, per unit and per year", () => {
  const result = compareLine(line({ quantity: "2", frequency: "monthly" }), [
    entry({ unitPrice: "48.00", vendorName: "Higher Co" }),
    entry({ unitPrice: "42.00" }),
  ]);
  assert.equal(result.verdict, "over");
  assert.equal(result.program?.unitPrice, 42);
  assert.equal(
    result.program?.vendorName,
    "Altamaha Office Supply",
    "the lowest price is the one shown",
  );
  assert.equal(result.matches, 2);
  assert.equal(result.savingsPerUnit, 13);
  assert.equal(result.savingsPercent, 24);
  assert.equal(result.savingsPerYear, 312, "13 × 2 cases × 12 months");
});

test("no yearly figure is invented when how many or how often is unknown", () => {
  assert.equal(compareLine(line({ quantity: "2" }), [entry()]).savingsPerYear, null);
  assert.equal(compareLine(line({ frequency: "monthly" }), [entry()]).savingsPerYear, null);
  assert.equal(
    compareLine(line({ quantity: "2", frequency: "as needed" }), [entry()]).savingsPerYear,
    null,
  );
});

test("a price at or below the program price is a good price", () => {
  assert.equal(compareLine(line({ unitPrice: "42.00" }), [entry()]).verdict, "good");
  assert.equal(compareLine(line({ unitPrice: "39.99" }), [entry()]).verdict, "good");
});

test("only current prices in the same unit, for the same item, count", () => {
  assert.equal(
    compareLine(line(), [entry({ priceStatus: "ended", unitPrice: "" })]).verdict,
    "none",
  );
  assert.equal(compareLine(line(), [entry({ unit: "ream" })]).verdict, "none");
  assert.equal(compareLine(line(), [entry({ catalogItem: "copy-paper-legal" })]).verdict, "none");
  assert.equal(compareLine(line(), []).verdict, "none");
  assert.equal(compareLine(line({ catalogItem: "", category: "" }), [entry()]).verdict, "none");
});

test("a toner line is compared only with the same cartridge model", () => {
  const toner = (description: string, unitPrice = "120.00") =>
    line({
      category: "printing-copiers",
      catalogItem: "toner-cartridge",
      description,
      unit: "each",
      unitPrice,
    });
  const book = [
    // Vendor-added lines on an open call have no catalog item, only the call's category.
    entry({
      title: "HP 58A compatible",
      unitPrice: "38.00",
      unit: "each",
      category: "printing-copiers",
      catalogItem: "",
    }),
    entry({
      title: "Brother TN-760",
      unitPrice: "29.00",
      unit: "each",
      category: "printing-copiers",
      catalogItem: "",
    }),
  ];
  const hp = compareLine(toner("HP 58A black"), book);
  assert.equal(hp.verdict, "over");
  assert.equal(hp.program?.title, "HP 58A compatible");
  assert.equal(compareLine(toner("Brother TN 760", "28.00"), book).verdict, "good");
  assert.equal(
    compareLine(toner("Canon 137"), book).verdict,
    "none",
    "another model's price is never used",
  );
  assert.equal(compareLine(toner("black toner"), book).verdict, "need_model");
  const otherCategory = [
    entry({ title: "HP 58A", unit: "each", category: "office-supplies", catalogItem: "" }),
  ];
  assert.equal(compareLine(toner("HP 58A"), otherCategory).verdict, "none");
});

test("the summary adds up only the yearly savings it could work out", () => {
  const book = [entry()];
  const summary = summarize([
    compareLine(line({ quantity: "1", frequency: "monthly" }), book),
    compareLine(line(), book),
    compareLine(line({ unitPrice: "40.00" }), book),
    compareLine(line({ catalogItem: "pens", description: "Pens", unit: "box" }), book),
  ]);
  assert.deepEqual(summary, {
    lines: 4,
    over: 2,
    good: 1,
    open: 1,
    perYear: 156,
    overWithoutYear: 1,
  });
});

// ---------------------------------------------------------------------------
// Cleaning what was sent
// ---------------------------------------------------------------------------

function sent(overrides: Partial<PriceCheckInput> = {}): PriceCheckInput {
  return {
    orgName: "Grace Chapel",
    contactName: "Ruth Hale",
    email: "Ruth@GraceChapel.example",
    phone: "(912) 555-0144",
    city: "Vidalia",
    state: "ga",
    zip: "30474",
    agreed: true,
    lines: [
      {
        catalogItem: "copy-paper-letter",
        unitPrice: "$55.00",
        supplier: "Big Box Office",
        quantity: "2",
        frequency: "monthly",
      },
      {
        catalogItem: "toner-cartridge",
        description: "HP 58A black",
        unitPrice: "120",
        supplier: "Local Toner",
      },
      { catalogItem: "", description: "Folding tables", unitPrice: "89", unit: "each" },
      { catalogItem: "", description: "", unitPrice: "" },
    ],
    ...overrides,
  };
}

test("a check cannot be sent without agreeing to how what is shared is used", () => {
  assert.throws(() => cleanPriceCheck(sent({ agreed: false })), /tick the box/);
  assert.match(agreementText("church"), /what I share helps other churches/);
  assert.match(agreementText("church"), /stay private/);
  assert.ok(sharingPromise("ministry").some((sentence) => sentence.includes("ministry’s name")));
  assert.ok(
    sharingPromise().some((sentence) =>
      /never name your church or tell anyone what you pay/.test(sentence),
    ),
  );
});

test("blank lines are dropped, catalog lines take the catalog unit, and prices are stored plainly", () => {
  const clean = cleanPriceCheck(sent());
  assert.equal(clean.lines.length, 3);
  assert.equal(clean.state, "GA");
  assert.equal(clean.email, "ruth@gracechapel.example");
  assert.deepEqual(clean.lines[0], {
    category: "office-supplies",
    catalogItem: "copy-paper-letter",
    description: checkItem("copy-paper-letter")!.name,
    supplier: "Big Box Office",
    unitPrice: "55.00",
    unit: "case",
    quantity: "2",
    frequency: "monthly",
  });
  assert.equal(clean.lines[2]!.category, "");
  assert.equal(clean.lines[2]!.unit, "each");
});

test("each line says what is wrong with it", () => {
  const one = (fields: PriceCheckInput["lines"][number]) => () =>
    cleanPriceCheck(sent({ lines: [fields] }));
  assert.throws(
    one({ catalogItem: "toner-cartridge", description: "black toner", unitPrice: "80" }),
    /Line 1: add the model/,
  );
  assert.throws(
    one({ catalogItem: "copy-paper-letter", unitPrice: "" }),
    /Line 1: enter what you pay/,
  );
  assert.throws(
    one({ catalogItem: "copy-paper-letter", unitPrice: "abc" }),
    /Line 1: enter the price/,
  );
  assert.throws(one({ catalogItem: "website", unitPrice: "20" }), /Line 1: pick what you buy/);
  assert.throws(one({ description: "", unitPrice: "20" }), /Line 1: tell us what you buy/);
  assert.throws(
    one({ catalogItem: "pens", unitPrice: "9", quantity: "lots" }),
    /how many as a number/,
  );
  assert.throws(one({ catalogItem: "pens", unitPrice: "9", frequency: "hourly" }), /how often/);
  assert.throws(() => cleanPriceCheck(sent({ lines: [] })), /at least one/);
  assert.throws(() => cleanPriceCheck(sent({ state: "Georgia" })), /two letters/);
});

// ---------------------------------------------------------------------------
// Saving, the private page, and asking for quotes
// ---------------------------------------------------------------------------

async function fresh(): Promise<Sql> {
  return freshProgramDb([
    ...PROGRAM_MIGRATIONS,
    "0013_source_church_needs.sql",
    "0014_need_org_kind.sql",
    "0015_need_campaign.sql",
    "0020_price_checks.sql",
  ]);
}

test("a saved check opens only from its private link and compares with today's prices", async () => {
  const sql = await fresh();
  const saved = await createPriceCheck(sql, sent(), { ip: "203.0.113.9" });
  assert.ok(saved);
  assert.equal((await readPriceCheckByToken(sql, "not-a-token")).state, "denied");
  assert.equal((await readPriceCheckByToken(sql, "x".repeat(43))).state, "denied");

  const today = await readPriceCheckByToken(sql, saved.token);
  assert.equal(today.state, "open");
  if (today.state !== "open") return;
  assert.equal(today.orgName, "Grace Chapel");
  assert.equal(today.place, "Vidalia, GA");
  assert.deepEqual(
    today.lines.map((row) => row.result.verdict),
    ["none", "none", "none"],
  );

  const later = await readPriceCheckByToken(sql, saved.token, {
    entries: [
      entry(),
      entry({
        title: "HP 58A",
        unitPrice: "150.00",
        unit: "each",
        category: "printing-copiers",
        catalogItem: "",
      }),
    ],
  });
  assert.equal(later.state, "open");
  if (later.state !== "open") return;
  assert.deepEqual(
    later.lines.map((row) => row.result.verdict),
    ["over", "good", "none"],
  );
  assert.equal(later.summary.perYear, 312);

  assert.equal(later.canOrder, true);
  assert.equal(later.lines[0]!.result.program?.referenceCode, "UUG-2026-0001");
  const signedOut = viewForViewer(later, false);
  if (signedOut.state !== "open") throw new Error("not open");
  assert.equal(signedOut.canOrder, false);
  const gated = signedOut.lines[0]!.result;
  assert.equal(gated.program?.vendorName, "Altamaha Office Supply", "who and how much stay public");
  assert.equal(gated.program?.unitPrice, 42);
  assert.equal(gated.savingsPerYear, 312);
  assert.equal(gated.program?.referenceCode, "", "how to order needs a free account");
  assert.deepEqual(gated.program?.priceContact, { name: "", title: "", email: "", phone: "" });
  assert.equal(viewForViewer(later, true), later);

  const email = priceCheckEmail(cleanPriceCheck(sent()), later, saved.token, SITE);
  assert.ok(email.text.includes(`${SITE}${priceCheckLinkPath(saved.token)}`));
  assert.match(email.subject, /about \$312\.00 a year/);
  assert.match(email.text, /A program price is \$42\.00 from Altamaha Office Supply/);
  assert.match(email.text, /We never name your church/);
});

test("a filled honeypot saves nothing, and one address cannot flood the desk", async () => {
  const sql = await fresh();
  assert.equal(await createPriceCheck(sql, sent({ hp: "bot" }), { ip: "203.0.113.9" }), null);
  for (let i = 0; i < PRICE_CHECK_IP_LIMIT; i += 1) {
    await createPriceCheck(sql, sent(), { ip: "203.0.113.10" });
  }
  await assert.rejects(
    createPriceCheck(sql, sent(), { ip: "203.0.113.10" }),
    /several price checks/,
  );
  assert.ok(
    await createPriceCheck(sql, sent(), { ip: "203.0.113.11" }),
    "another address is not held up",
  );
});

test("a line with no program price becomes a need, once, without typing anything again", async () => {
  const sql = await fresh();
  const saved = (await createPriceCheck(sql, sent(), { ip: "203.0.113.9" }))!;
  const view = await readPriceCheckByToken(sql, saved.token);
  if (view.state !== "open") throw new Error("not open");
  const paper = view.lines[0]!;

  await assert.rejects(
    needInputForLine(sql, { token: "y".repeat(43), lineId: paper.id }),
    /not valid/,
  );
  await assert.rejects(
    needInputForLine(sql, { token: saved.token, lineId: "nope" }),
    /not on this price check/,
  );

  const { need } = await needInputForLine(sql, { token: saved.token, lineId: paper.id });
  assert.equal(need.churchName, "Grace Chapel");
  assert.equal(need.email, "ruth@gracechapel.example");
  assert.equal(need.category, "office-supplies");
  assert.equal(need.quantity, "2 case");
  assert.match(need.details ?? "", /About 2 case, every month/);
  assert.ok(
    !(need.details ?? "").includes("Big Box Office"),
    "the supplier's name does not go onto a bid",
  );
  assert.ok(!(need.details ?? "").includes("55"), "what they pay does not go onto a bid");

  const created = (await createNeed(sql, need, { ip: "203.0.113.9" }))!;
  await linkLineToNeed(sql, paper.id, created.id);
  await assert.rejects(
    needInputForLine(sql, { token: saved.token, lineId: paper.id }),
    /already getting quotes/,
  );
  const needs = await readNeedsDesk(sql);
  assert.equal(needs.needs.length, 1);
  assert.equal(needs.needs[0]!.churchName, "Grace Chapel");
});

test("the desk sees every check, and named suppliers with good or unpriced lines as leads", async () => {
  const sql = await fresh();
  await createPriceCheck(sql, sent(), { ip: "203.0.113.9" });
  const desk = await readPriceChecksDesk(sql, {
    entries: [
      entry(),
      entry({
        title: "HP 58A",
        unitPrice: "150.00",
        unit: "each",
        category: "printing-copiers",
        catalogItem: "",
      }),
    ],
  });
  assert.equal(desk.checks.length, 1);
  assert.equal(desk.checks[0]!.email, "ruth@gracechapel.example");
  assert.deepEqual(
    desk.leads.map((lead) => [lead.supplier, lead.verdict, lead.state]),
    [["Local Toner", "good", "GA"]],
    "a supplier charging more than the program is not a lead; a line with no supplier named is not either",
  );
  const notice = priceCheckNotice(cleanPriceCheck(sent()), { id: "c1", saved: true });
  assert.match(notice.subject, /Price check: Grace Chapel \(GA\), 3 items/);
  assert.match(notice.text, /Never name this church to them/);
});
