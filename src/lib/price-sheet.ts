/**
 * The open price call's spreadsheet (owner, 2026-12-02: "Maybe they can upload
 * a PDF or Excel sheet or enter their items directly individually").
 *
 * A vendor downloads the catalog as a CSV (one row per item, their saved prices
 * filled in), fills it in Excel or Sheets, and uploads it back as .csv or .xlsx.
 * The file is read in the vendor's own browser; rows become form lines the
 * vendor checks before saving. Nothing here touches the server.
 *
 * Imported by node's test runner: relative imports, no framework code.
 */

export type SheetItem = { id: string; name: string; unit: string };

export type SheetLine = {
  product: string;
  sku: string;
  unitPrice: string;
  unit: string;
  minOrder: string;
  notes: string;
  /** Typed on the form only; the spreadsheet does not carry it. */
  publicPrice?: string;
  publicSource?: string;
};

export const SHEET_HEADERS = [
  "Item ID",
  "Item",
  "Our unit",
  "Your product (brand, model)",
  "Your item #",
  "Your price (USD)",
  "Your unit",
  "Minimum order",
  "Notes",
] as const;

type Field = "id" | "item" | keyof SheetLine;

/** Header words we accept, so a vendor's own column names still match. */
const ALIASES: [Field, RegExp][] = [
  ["id", /^item ?id$|^id$/],
  ["unitPrice", /price|cost|each|amount/],
  ["sku", /item ?#|item ?number|sku|part|model ?#|catalog ?#/],
  ["product", /product|brand|model|description of your/],
  ["minOrder", /minimum|min\.? ?order|moq/],
  ["unit", /^your unit$|^unit$|^uom$|unit of measure|^pack/],
  ["notes", /note|comment|detail/],
  ["item", /^item$|^item name$|^name$|description|^what$/],
];

function fieldFor(header: string): Field | null {
  const h = header.trim().toLowerCase().replace(/\s+/g, " ");
  if (!h || h === "our unit") return null;
  for (const [field, pattern] of ALIASES) if (pattern.test(h)) return field;
  return null;
}

function csvCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** The download: every item, with the vendor's saved line when there is one. */
export function buildSheetCsv(items: SheetItem[], saved: Map<string, SheetLine>): string {
  const rows = [SHEET_HEADERS.map(String)];
  for (const item of items) {
    const line = saved.get(item.id);
    rows.push([
      item.id,
      item.name,
      item.unit,
      line?.product ?? "",
      line?.sku ?? "",
      line?.unitPrice ?? "",
      line?.unit ?? "",
      line?.minOrder ?? "",
      line?.notes ?? "",
    ]);
  }
  return `${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const body = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i]!;
    if (quoted) {
      if (ch === '"' && body[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && body[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((value) => value.trim()));
}

/** "$1,234.50" -> "1234.50"; leaves anything else as typed for the server to judge. */
export function sheetPrice(raw: string): string {
  const value = raw.trim().replace(/^\$/, "").replace(/,/g, "").trim();
  return /^\d+(\.\d+)?$/.test(value) ? value : raw.trim();
}

export type SheetMatch = {
  /** Lines for catalog items, by item id. */
  lines: Map<string, SheetLine>;
  /** Rows naming something not on the list, with a price: added as the vendor's own items. */
  added: (SheetLine & { name: string })[];
  /** Rows we could not use (no price, or no item at all), for the vendor to see. */
  skipped: number;
  /** No header row we recognised. */
  unreadable: boolean;
};

/** Turn uploaded rows (first row = headers) into form lines. */
export function matchSheet(rows: unknown[][], items: SheetItem[]): SheetMatch {
  const out: SheetMatch = { lines: new Map(), added: [], skipped: 0, unreadable: false };
  const cells = rows.map((row) => row.map((value) => (value === null || value === undefined ? "" : String(value))));
  // The header row has a price column and at least one more we know (a title
  // line like "Our price list" above the table is not a header).
  const headerAt = cells.findIndex((row) => {
    const fields = row.map(fieldFor);
    return fields.includes("unitPrice") && fields.filter(Boolean).length >= 2;
  });
  if (headerAt < 0) return { ...out, unreadable: true };
  const columns = cells[headerAt]!.map(fieldFor);
  const byId = new Map(items.map((item) => [item.id, item]));
  const byName = new Map(items.map((item) => [item.name.trim().toLowerCase(), item]));
  for (const row of cells.slice(headerAt + 1)) {
    const get = (field: Field) => {
      const at = columns.indexOf(field);
      return at >= 0 ? (row[at] ?? "").trim() : "";
    };
    const line: SheetLine = {
      product: get("product"),
      sku: get("sku"),
      unitPrice: sheetPrice(get("unitPrice")),
      unit: get("unit"),
      minOrder: get("minOrder"),
      notes: get("notes"),
    };
    const name = get("item");
    const item = byId.get(get("id")) ?? byName.get(name.toLowerCase());
    if (item) {
      if (line.unitPrice || line.product) out.lines.set(item.id, line);
      else out.skipped += 1;
    } else if (name && line.unitPrice) {
      out.added.push({ ...line, name });
    } else if (row.some((value) => value.trim())) {
      out.skipped += 1;
    }
  }
  return out;
}
