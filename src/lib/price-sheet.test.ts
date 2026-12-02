import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSheetCsv, matchSheet, parseCsv, sheetPrice, SHEET_HEADERS } from "./price-sheet.ts";

const ITEMS = [
  { id: "i1", name: "Copy paper, letter", unit: "case" },
  { id: "i2", name: "Pens, ballpoint", unit: "box" },
];

test("the download lists every item with the vendor's saved line, and reads back to the same lines", () => {
  const saved = new Map([
    ["i1", { product: 'Hammermill "Copy Plus", 20 lb', sku: "HAM-1", unitPrice: "42.50", unit: "case", minOrder: "", notes: "" }],
  ]);
  const csv = buildSheetCsv(ITEMS, saved);
  const rows = parseCsv(csv);
  assert.deepEqual(rows[0], [...SHEET_HEADERS]);
  assert.equal(rows.length, 3);
  assert.equal(rows[1]![3], 'Hammermill "Copy Plus", 20 lb', "quotes and commas survive");
  const match = matchSheet(rows, ITEMS);
  assert.equal(match.unreadable, false);
  assert.deepEqual(match.lines.get("i1"), saved.get("i1"));
  assert.equal(match.lines.has("i2"), false, "an empty row is not a line");
  assert.equal(match.skipped, 1);
});

test("a vendor's own sheet: matched by item name, prices cleaned, unknown items added", () => {
  const rows = [
    ["Our price list"],
    ["Description", "SKU", "Price", "UOM", "MOQ", "Comments"],
    ["pens, ballpoint", "BIC-12", "$1,204.00", "case of 144", "2", "Blue or black"],
    ["Bulletin paper 11x17", "BP-1", "18", "ream", "", ""],
    ["Something with no price", "", "", "", "", ""],
  ];
  const match = matchSheet(rows, ITEMS);
  assert.deepEqual(match.lines.get("i2"), {
    product: "",
    sku: "BIC-12",
    unitPrice: "1204.00",
    unit: "case of 144",
    minOrder: "2",
    notes: "Blue or black",
  });
  assert.deepEqual(match.added.map((row) => [row.name, row.unitPrice, row.unit]), [["Bulletin paper 11x17", "18", "ream"]]);
  assert.equal(match.skipped, 1);
});

test("a file with no price column says so instead of guessing", () => {
  assert.equal(matchSheet([["Name", "Phone"], ["Ann", "555"]], ITEMS).unreadable, true);
  assert.equal(sheetPrice("12.5 each"), "12.5 each", "left as typed for the server to refuse");
  assert.deepEqual(parseCsv('a,"b\r\nc"\r\n\r\n,\n'), [["a", "b\r\nc"]]);
});
