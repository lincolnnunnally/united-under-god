import assert from "node:assert/strict";
import { test } from "node:test";
import { ATTESTED, freshProgramDb } from "./program-test-db.ts";
import type { Sql } from "./db.ts";
import {
  addSupplier,
  assertTakingVendors,
  closedCatalogsAdded,
  controlFor,
  describeStates,
  endSupplier,
  readCatalogControls,
  setEnrollment,
  shownTo,
  type CatalogControl,
} from "./catalog-slots.ts";
import { readOpenCall, submitOpenCallPrices } from "./open-calls.ts";
import { saveProfile } from "./vendor-portal-store.ts";
import { cleanVendorSignup, createVendor, updateVendor } from "./vendor-store.ts";
import { VENDOR_TERMS_VERSION } from "./vendor-terms.ts";

async function vendor(
  sql: Sql,
  company: string,
  area: { states?: string[]; nationwide?: boolean },
  options: { categories?: string[]; status?: "pending" | "approved" } = {},
) {
  const { id } = await createVendor(
    sql,
    cleanVendorSignup({
      company,
      contactName: "Ann",
      email: `${company.toLowerCase().replace(/\W+/g, "")}@vendor.example`,
      phone: "912-555-0100",
      categories: options.categories ?? ["printing-copiers"],
      states: area.states ?? [],
      nationwide: Boolean(area.nationwide),
      insured: "yes",
      agreed: true,
      termsVersion: VENDOR_TERMS_VERSION,
    }),
    { ip: "" },
  );
  if ((options.status ?? "approved") === "approved")
    await updateVendor(sql, id, { status: "approved" }, "lincoln");
  return id;
}

const COPIERS: CatalogControl = {
  categoryId: "printing-copiers",
  enrollment: "open",
  note: "",
  suppliers: [
    { id: "s1", vendorId: "dex", company: "DEX", states: ["FL", "GA"], note: "", since: "" },
  ],
};

test("in a supplier's state a church sees that supplier only; elsewhere every vendor that serves it", () => {
  const local = { id: "local", states: ["GA"] };
  const twoStates = { id: "two", states: ["AL", "GA"] };
  const national = { id: "nat", nationwide: true };
  const dex = { id: "dex", states: ["FL", "GA", "SC"] };

  // Georgia: DEX only.
  assert.equal(shownTo(COPIERS, dex, "dex", "GA"), true);
  assert.equal(shownTo(COPIERS, local, "local", "GA"), false);
  assert.equal(shownTo(COPIERS, national, "nat", "GA"), false);
  assert.equal(shownTo(COPIERS, undefined, "old-award", "GA"), false);
  // Alabama has no supplier: everyone who serves it, as before.
  assert.equal(shownTo(COPIERS, twoStates, "two", "AL"), true);
  assert.equal(shownTo(COPIERS, national, "nat", "AL"), true);
  assert.equal(shownTo(COPIERS, local, "local", "AL"), false);
  assert.equal(shownTo(COPIERS, undefined, "old-award", "AL"), true);
  // South Carolina: DEX serves it but is not named supplier there, so it is one vendor among many.
  assert.equal(shownTo(COPIERS, dex, "dex", "SC"), true);
  assert.equal(shownTo(COPIERS, national, "nat", "SC"), true);

  // Every state: a vendor that only serves supplied states is not listed at all.
  assert.equal(shownTo(COPIERS, local, "local", ""), false);
  assert.equal(shownTo(COPIERS, twoStates, "two", ""), true);
  assert.equal(shownTo(COPIERS, national, "nat", ""), true);
  assert.equal(shownTo(COPIERS, dex, "dex", ""), true);

  // A catalog with no supplier lists everyone, as before.
  const plain = controlFor({}, "printing-copiers");
  assert.equal(shownTo(plain, local, "local", "GA"), true);
  assert.equal(shownTo(plain, local, "local", ""), true);
});

test("states read as a short line", () => {
  assert.equal(describeStates(["GA"]), "Georgia");
  assert.equal(describeStates(["FL", "GA"]), "Florida and Georgia");
  assert.equal(describeStates(["AL", "FL", "GA"]), "Alabama, Florida, and Georgia");
  assert.equal(
    describeStates(["AL", "FL", "GA", "SC", "TN"]),
    "Alabama, Florida, Georgia, and 2 other states",
  );
});

test("a closed catalog takes no new vendors; vendors already in it keep working", async () => {
  const sql = await freshProgramDb();
  const inside = await vendor(sql, "Inside Copier Co", { states: ["GA"] });
  const newcomer = await vendor(
    sql,
    "Newcomer Office",
    { states: ["GA"] },
    { categories: ["office-supplies"] },
  );

  await setEnrollment(
    sql,
    { categoryId: "printing-copiers", enrollment: "closed", note: "Reopens in March." },
    "lincoln",
  );
  const controls = await readCatalogControls(sql);
  assert.equal(controls["printing-copiers"]?.enrollment, "closed");

  // Sign-up and category requests.
  assert.deepEqual(
    closedCatalogsAdded(controls, [], ["printing-copiers/copiers", "office-supplies/office-paper"]),
    ["printing-copiers"],
  );
  assert.deepEqual(
    closedCatalogsAdded(controls, ["printing-copiers/copiers"], ["printing-copiers/toner-ink"]),
    [],
  );
  await assert.rejects(
    assertTakingVendors(sql, [], ["printing-copiers/copiers"]),
    /Copiers, printers, and toner is not taking new vendors right now\. Reopens in March\./,
  );
  await assert.rejects(
    saveProfile(sql, newcomer, {
      description: "",
      website: "",
      phone: "912-555-0100",
      nationwide: false,
      states: ["GA"],
      places: "",
      categories: ["office-supplies/office-paper", "printing-copiers/copiers"],
    }),
    /not taking new vendors/,
  );

  // The price call: the newcomer is told why and cannot save; the vendor already in it can.
  const view = await readOpenCall(sql, "printing-copiers", newcomer);
  assert.match(view.closed, /not taking new vendors/);
  const item = view.items.find((row) => row.name.startsWith("Toner"))!;
  await assert.rejects(
    submitOpenCallPrices(sql, newcomer, {
      categoryId: "printing-copiers",
      lines: [{ itemId: item.id, unitPrice: "80" }],
      ...ATTESTED,
    }),
    /not taking new vendors/,
  );
  assert.equal((await readOpenCall(sql, "printing-copiers", inside)).closed, "");
  const saved = await submitOpenCallPrices(sql, inside, {
    categoryId: "printing-copiers",
    lines: [{ itemId: item.id, unitPrice: "80" }],
    ...ATTESTED,
  });
  assert.equal(saved.priced, 1);

  // Opening it again lets the newcomer in.
  await setEnrollment(sql, { categoryId: "printing-copiers", enrollment: "open" }, "lincoln");
  assert.equal((await readOpenCall(sql, "printing-copiers", newcomer)).closed, "");
});

test("a program supplier must be approved, in the catalog, serve the states, and not share a state", async () => {
  const sql = await freshProgramDb();
  const dex = await vendor(sql, "DEX Imaging", { states: ["AL", "FL", "GA"] });
  const local = await vendor(sql, "Savannah Copier", { states: ["GA"] });
  const pending = await vendor(sql, "Pending Copier", { states: ["GA"] }, { status: "pending" });
  const office = await vendor(
    sql,
    "Paper Only",
    { states: ["GA"] },
    { categories: ["office-supplies"] },
  );

  await assert.rejects(
    addSupplier(
      sql,
      { categoryId: "printing-copiers", vendorId: pending, states: ["GA"] },
      "lincoln",
    ),
    /Approve Pending Copier/,
  );
  await assert.rejects(
    addSupplier(
      sql,
      { categoryId: "printing-copiers", vendorId: office, states: ["GA"] },
      "lincoln",
    ),
    /not in the Copiers, printers, and toner catalog/,
  );
  await assert.rejects(
    addSupplier(
      sql,
      { categoryId: "printing-copiers", vendorId: dex, states: ["GA", "TX"] },
      "lincoln",
    ),
    /does not list TX/,
  );
  await assert.rejects(
    addSupplier(sql, { categoryId: "printing-copiers", vendorId: dex, states: [] }, "lincoln"),
    /Pick the states/,
  );

  const first = await addSupplier(
    sql,
    { categoryId: "printing-copiers", vendorId: dex, states: ["ga", "FL"] },
    "lincoln",
  );
  await assert.rejects(
    addSupplier(
      sql,
      { categoryId: "printing-copiers", vendorId: local, states: ["GA"] },
      "lincoln",
    ),
    /DEX Imaging already supplies GA/,
  );
  const control = controlFor(
    await readCatalogControls(sql, "printing-copiers"),
    "printing-copiers",
  );
  assert.deepEqual(
    control.suppliers.map((row) => ({ company: row.company, states: row.states })),
    [{ company: "DEX Imaging", states: ["FL", "GA"] }],
  );
  // Other catalogs are untouched.
  assert.deepEqual(controlFor(await readCatalogControls(sql), "office-supplies").suppliers, []);

  // Ending it frees the state for someone else.
  await endSupplier(sql, first, "lincoln");
  await addSupplier(
    sql,
    { categoryId: "printing-copiers", vendorId: local, states: ["GA"] },
    "lincoln",
  );
  const after = controlFor(await readCatalogControls(sql, "printing-copiers"), "printing-copiers");
  assert.deepEqual(
    after.suppliers.map((row) => row.company),
    ["Savannah Copier"],
  );

  // A supplier that is no longer approved drops out of what churches see.
  await updateVendor(sql, local, { status: "removed" }, "lincoln");
  assert.deepEqual(
    controlFor(await readCatalogControls(sql, "printing-copiers"), "printing-copiers").suppliers,
    [],
  );
});
