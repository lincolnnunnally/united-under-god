import assert from "node:assert/strict";
import { test } from "node:test";
import { ATTESTED, freshProgramDb } from "./program-test-db.ts";
import type { Sql } from "./db.ts";
import { getSpendCategory } from "./church-spend.ts";
import {
  callItems,
  ensureOpenCall,
  lineNotes,
  openCallCategories,
  openCallCounts,
  publishVendorOpenCalls,
  readOpenCall,
  submitOpenCallPrices,
} from "./open-calls.ts";
import { listBook } from "./source-store.ts";
import { acceptTermsInPortal } from "./vendor-portal-store.ts";
import { cleanVendorSignup, createVendor, updateVendor } from "./vendor-store.ts";
import { VENDOR_TERMS_VERSION } from "./vendor-terms.ts";

async function vendor(sql: Sql, company: string, email: string, status: "pending" | "approved" = "approved") {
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
  if (status === "approved") await updateVendor(sql, id, { status: "approved" }, "lincoln");
  return id;
}

async function itemId(sql: Sql, catalogItem: string) {
  const view = await readOpenCall(sql, "office-supplies", await anyVendor(sql));
  const rows = await sql<{ id: string }>`
    select id from source_bid_items where bid_id = ${view.bidId} and catalog_item = ${catalogItem}
  `;
  return rows[0]!.id;
}

async function anyVendor(sql: Sql) {
  const rows = await sql<{ id: string }>`select id from source_vendors order by created_at limit 1`;
  return rows[0]!.id;
}

test("every catalog with something to price has a call; licensed-only insurance goes by introduction", () => {
  const ids = openCallCategories().map((category) => category.id);
  assert.equal(ids.length, 30);
  assert.ok(!ids.includes("insurance"));
  assert.ok(ids.includes("office-supplies"));
  const office = getSpendCategory("office-supplies")!;
  assert.ok(callItems(office).length > 0 && callItems(office).length <= 40);
});

test("a call is opened once per catalog, with the catalog's items", async () => {
  const sql = await freshProgramDb();
  const first = await ensureOpenCall(sql, "office-supplies");
  const again = await ensureOpenCall(sql, "office-supplies");
  assert.equal(first, again);
  const rows = await sql`select count(*)::int as n from source_bid_items where bid_id = ${first}`;
  assert.equal(Number(rows[0]!.n), callItems(getSpendCategory("office-supplies")!).length);
  await assert.rejects(ensureOpenCall(sql, "insurance"), /by introduction/);
});

test("no single winner: two approved vendors' prices are both listed, public, with their own product", async () => {
  const sql = await freshProgramDb();
  const a = await vendor(sql, "Hartwell & Sons", "ann@hartwell.example");
  const b = await vendor(sql, "Coastal Office", "bo@coastal.example");
  const paper = await itemId(sql, "copy-paper-letter");
  const one = await submitOpenCallPrices(sql, a, {
    categoryId: "office-supplies",
    lines: [{ itemId: paper, unitPrice: "42.50", product: "Hammermill Copy Plus", sku: "HAM-105007", unit: "case", minOrder: "2 cases" }],
    ...ATTESTED,
  });
  assert.deepEqual({ priced: one.priced, published: one.published, waiting: one.waiting }, { priced: 1, published: 1, waiting: false });
  await submitOpenCallPrices(sql, b, {
    categoryId: "office-supplies",
    lines: [{ itemId: paper, unitPrice: "39.99", unit: "case" }],
    ...ATTESTED,
  });
  const book = (await listBook(sql)).filter((entry) => entry.catalogItem === "copy-paper-letter");
  assert.deepEqual(book.map((entry) => entry.vendorName).sort(), ["Coastal Office", "Hartwell & Sons"]);
  const hartwell = book.find((entry) => entry.vendorName === "Hartwell & Sons")!;
  assert.equal(hartwell.unitPrice, "42.50");
  assert.equal(hartwell.unit, "case");
  assert.equal(hartwell.notes, "Hammermill Copy Plus · Item # HAM-105007 · Minimum order: 2 cases");
  assert.match(hartwell.referenceCode, /^UUG-\d{4}-\d{4}$/);
  assert.equal(hartwell.vendorId, a);
  assert.equal((await openCallCounts(sql)).get("office-supplies"), 2);
});

test("a pending vendor's prices wait for approval, then publish", async () => {
  const sql = await freshProgramDb();
  const id = await vendor(sql, "New Supply Co", "new@supply.example", "pending");
  const pens = await itemId(sql, "pens");
  const out = await submitOpenCallPrices(sql, id, {
    categoryId: "office-supplies",
    lines: [{ itemId: pens, unitPrice: "9.00" }],
    ...ATTESTED,
  });
  assert.equal(out.waiting, true);
  assert.equal(out.published, 0);
  assert.equal((await listBook(sql)).length, 0, "nothing listed before approval");
  assert.equal((await readOpenCall(sql, "office-supplies", id)).live, false);
  await updateVendor(sql, id, { status: "approved" }, "lincoln");
  assert.equal(await publishVendorOpenCalls(sql, id), 1);
  assert.equal(await publishVendorOpenCalls(sql, id), 1, "safe to call again");
  const book = await listBook(sql);
  assert.equal(book.length, 1, "publishing twice adds nothing");
  assert.equal(book[0]!.unitPrice, "9.00");
});

test("a listed price may go down in its term (same reference) but not up; clearing it takes it off", async () => {
  const sql = await freshProgramDb();
  const id = await vendor(sql, "Hartwell & Sons", "ann@hartwell.example");
  const paper = await itemId(sql, "copy-paper-letter");
  const save = (price: string) =>
    submitOpenCallPrices(sql, id, { categoryId: "office-supplies", lines: [{ itemId: paper, unitPrice: price }], ...ATTESTED });
  await save("42.50");
  const before = (await listBook(sql))[0]!;
  await save("40.00");
  const after = await listBook(sql);
  assert.equal(after.length, 1);
  assert.equal(after[0]!.unitPrice, "40.00");
  assert.equal(after[0]!.referenceCode, before.referenceCode, "same reference and term");
  await assert.rejects(save("45.00"), /can lower a listed price, but not raise it/);
  assert.equal((await listBook(sql))[0]!.unitPrice, "40.00", "the refused raise changed nothing");
  await submitOpenCallPrices(sql, id, {
    categoryId: "office-supplies",
    lines: [{ itemId: paper, unitPrice: "" }],
    added: [{ name: "Recycled copy paper, letter", unitPrice: "44.00", unit: "case" }],
    ...ATTESTED,
  });
  const book = await listBook(sql);
  assert.deepEqual(book.map((entry) => entry.title), ["Recycled copy paper, letter"], "cleared line is off; added item is on");
});

test("an added item is the vendor's own: other vendors do not see it on their call", async () => {
  const sql = await freshProgramDb();
  const a = await vendor(sql, "Hartwell & Sons", "ann@hartwell.example");
  const b = await vendor(sql, "Coastal Office", "bo@coastal.example");
  await submitOpenCallPrices(sql, a, {
    categoryId: "office-supplies",
    lines: [],
    added: [{ name: "Church bulletin paper, 11x17", unitPrice: "18.00" }],
    ...ATTESTED,
  });
  const mine = await readOpenCall(sql, "office-supplies", a);
  const theirs = await readOpenCall(sql, "office-supplies", b);
  assert.ok(mine.items.some((item) => item.added && item.name === "Church bulletin paper, 11x17"));
  assert.ok(!theirs.items.some((item) => item.added));
  const added = mine.items.find((item) => item.added)!;
  await assert.rejects(
    submitOpenCallPrices(sql, b, { categoryId: "office-supplies", lines: [{ itemId: added.id, unitPrice: "1" }], ...ATTESTED }),
    /does not belong/,
  );
});

test("prices need a price and an attested price contact", async () => {
  const sql = await freshProgramDb();
  const id = await vendor(sql, "Hartwell & Sons", "ann@hartwell.example");
  const paper = await itemId(sql, "copy-paper-letter");
  await assert.rejects(
    submitOpenCallPrices(sql, id, { categoryId: "office-supplies", lines: [{ itemId: paper, unitPrice: "" }], ...ATTESTED }),
    /at least one item/,
  );
  await assert.rejects(
    submitOpenCallPrices(sql, id, { categoryId: "office-supplies", lines: [{ itemId: paper, unitPrice: "5" }], priceContact: ATTESTED.priceContact, attested: false }),
    /Tick/,
  );
  assert.equal(lineNotes({ product: "", sku: "", minOrder: "", notes: "" }), "");
});

test("a price priced again after its term ended starts a new term with a new reference; the old term is kept", async () => {
  const sql = await freshProgramDb();
  const id = await vendor(sql, "Hartwell & Sons", "ann@hartwell.example");
  const paper = await itemId(sql, "copy-paper-letter");
  const save = (price: string) =>
    submitOpenCallPrices(sql, id, { categoryId: "office-supplies", lines: [{ itemId: paper, unitPrice: price }], ...ATTESTED });
  await save("42.50");
  const first = (await listBook(sql))[0]!;
  await sql`update source_buying_book set effective_on = '2024-01-01', expires_on = '2025-01-01'`;
  assert.equal((await listBook(sql))[0]!.priceStatus, "ended");
  await save("44.00"); // after the term, a new price may be higher
  const [again] = await listBook(sql);
  assert.equal(again!.priceStatus, "current");
  assert.equal(again!.unitPrice, "44.00");
  assert.notEqual(again!.referenceCode, first.referenceCode, "a new term has a new reference");
  assert.ok(again!.goodThrough > new Date().toISOString().slice(0, 10));
  const history = await sql`select reference_code, expires_on, reason from source_book_history`;
  assert.deepEqual(
    history.map((row) => [row.reference_code, row.expires_on, row.reason]),
    [[first.referenceCode, "2025-01-01", "updated"]],
  );
});

test("an approved vendor still on older terms waits; accepting the current terms lists its prices", async () => {
  const sql = await freshProgramDb();
  const id = await vendor(sql, "Hartwell & Sons", "ann@hartwell.example");
  await sql`update source_vendors set terms_version = '2026-10-27' where id = ${id}`;
  const paper = await itemId(sql, "copy-paper-letter");
  const out = await submitOpenCallPrices(sql, id, {
    categoryId: "office-supplies",
    lines: [{ itemId: paper, unitPrice: "42.50" }],
    ...ATTESTED,
  });
  assert.equal(out.waiting, true);
  assert.equal((await listBook(sql)).length, 0);
  await acceptTermsInPortal(sql, id, { agreed: true, termsVersion: VENDOR_TERMS_VERSION, ip: "" });
  assert.equal(await publishVendorOpenCalls(sql, id), 1, "what the portal's accept-terms action now calls");
  assert.equal((await listBook(sql))[0]!.unitPrice, "42.50");
});

test("openCallPricesNotice: a pending vendor's save points the owner to the desk", async () => {
  const { openCallPricesNotice } = await import("./open-calls.ts");
  const view = { company: "Acme Office", categoryId: "printing-copiers", categoryName: "Printing, copiers, and signage" };
  const contact = { name: "Ann", title: "VP Sales", email: "ann@example.com", phone: "912-555-0100" };
  const waiting = openCallPricesNotice(view, { priced: 3, published: 0, waiting: true }, contact, 1);
  assert.equal(waiting.subject, "Prices to review: Acme Office, printing, copiers, and signage");
  assert.match(waiting.text, /saved 3 prices/);
  assert.match(waiting.text, /1 of them are items they added/);
  assert.match(waiting.text, /buying\/desk/);
  assert.match(waiting.text, /Ann · VP Sales · ann@example.com · 912-555-0100/);
  const listed = openCallPricesNotice(view, { priced: 1, published: 1, waiting: false }, contact);
  assert.equal(listed.subject, "Prices listed: Acme Office, printing, copiers, and signage");
  assert.match(listed.text, /1 is listed now/);
  assert.match(listed.text, /buying\/printing-copiers/);
  assert.doesNotMatch(listed.text, /desk/);
});

test("a standing call follows the catalog: new items appear, dropped ones are hidden, in catalog order", async () => {
  const sql = await freshProgramDb();
  const id = await vendor(sql, "Acme Copiers", "acme@example.com");
  const bidId = await ensureOpenCall(sql, "printing-copiers");
  // As if the call had been opened before the catalog changed: one item gone, one old item still there.
  await sql`delete from source_bid_items where bid_id = ${bidId} and catalog_item = 'copier-install'`;
  await sql`insert into source_bid_items (id, bid_id, description, quantity, unit, catalog_item, sort_order, added_by_vendor)
    values ('old-sign', ${bidId}, 'Outdoor monument or marquee sign', '1', 'per project', 'outdoor-sign', 99, '')`;
  const view = await readOpenCall(sql, "printing-copiers", id);
  const names = view.items.map((item) => item.name);
  assert.ok(names.includes("Delivery, installation, network setup, and training"));
  assert.ok(!names.includes("Outdoor monument or marquee sign"));
  assert.deepEqual(names, callItems(getSpendCategory("printing-copiers")!).map((item) => item.name));
});
