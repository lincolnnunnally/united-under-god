import type { Sql } from "./db.ts";
import { getSpendCategory } from "./church-spend.ts";
import { US_STATES, cleanStates } from "./vendor-store.ts";
import { isRankedCategory } from "./vendor-rank.ts";

/**
 * Vendor slots per catalog (owner, 2026-12-04), built on the vendor's existing
 * service area (states, places, nationwide) and the catalog page's "Where are
 * you?" filter.
 *
 * - Enrollment: a catalog is open to new vendors, or closed. Closing it stops
 *   new sign-ups, new category requests, and first price lists from vendors not
 *   already in it. Vendors already in it keep their listing and their prices.
 * - Program supplier: a vendor the owner chose as the one supplier of a catalog
 *   in some states (a copier dealer whose prices were good enough, in the area
 *   it can service). In those states a church sees that vendor only. Every other
 *   state lists every approved vendor that serves it, as before, so local
 *   vendors still cover what the supplier does not.
 *
 * Imported by node's test runner: relative imports, no framework code.
 */

export type Enrollment = "open" | "closed";

export type CatalogSupplier = {
  id: string;
  vendorId: string;
  company: string;
  /** Two-letter state codes this vendor supplies alone. */
  states: string[];
  note: string;
  since: string;
};

export type CatalogControl = {
  categoryId: string;
  enrollment: Enrollment;
  /** Shown to vendors with the status, e.g. "Reopens in March". */
  note: string;
  suppliers: CatalogSupplier[];
};

/** Only catalogs with a setting or a supplier; every other catalog is open with no supplier. */
export type CatalogControls = Record<string, CatalogControl>;

const ALL_STATES = US_STATES.map((state) => state.code);

function text(value: unknown) {
  return value === null || value === undefined ? "" : String(value);
}

function list(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function iso(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  return text(value);
}

/** 42P01 (no table): migrations/0019_catalog_slots.sql is not applied yet. */
function notMigrated(err: unknown) {
  return Boolean(err && typeof err === "object" && "code" in err && String(err.code) === "42P01");
}

export function controlFor(controls: CatalogControls, categoryId: string): CatalogControl {
  return controls[categoryId] ?? { categoryId, enrollment: "open", note: "", suppliers: [] };
}

export function isEnrollmentOpen(controls: CatalogControls, categoryId: string): boolean {
  return controlFor(controls, categoryId).enrollment === "open";
}

/** The catalog's settings and active suppliers. One catalog, or all of them. */
export async function readCatalogControls(sql: Sql, categoryId?: string): Promise<CatalogControls> {
  try {
    const settings = categoryId
      ? await sql`select category, enrollment, note from source_catalog_settings where category = ${categoryId}`
      : await sql`select category, enrollment, note from source_catalog_settings`;
    const suppliers = categoryId
      ? await sql`
          select s.id, s.category, s.vendor_id, s.states, s.note, s.created_at, v.company
          from source_catalog_suppliers s join source_vendors v on v.id = s.vendor_id
          where s.ended_at is null and v.status = 'approved' and s.category = ${categoryId}
          order by s.created_at`
      : await sql`
          select s.id, s.category, s.vendor_id, s.states, s.note, s.created_at, v.company
          from source_catalog_suppliers s join source_vendors v on v.id = s.vendor_id
          where s.ended_at is null and v.status = 'approved'
          order by s.created_at`;
    const out: CatalogControls = {};
    for (const row of settings) {
      const id = text(row.category);
      out[id] = {
        categoryId: id,
        enrollment: text(row.enrollment) === "closed" ? "closed" : "open",
        note: text(row.note),
        suppliers: [],
      };
    }
    for (const row of suppliers) {
      const id = text(row.category);
      out[id] ??= { categoryId: id, enrollment: "open", note: "", suppliers: [] };
      out[id].suppliers.push({
        id: text(row.id),
        vendorId: text(row.vendor_id),
        company: text(row.company),
        states: list(row.states),
        note: text(row.note),
        since: iso(row.created_at),
      });
    }
    return out;
  } catch (err) {
    if (notMigrated(err)) return {};
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Who a church sees
// ---------------------------------------------------------------------------

/** The program supplier for a state, or null when every vendor serving it is listed. */
export function supplierIn(control: CatalogControl, state: string): CatalogSupplier | null {
  if (!state) return null;
  return control.suppliers.find((supplier) => supplier.states.includes(state)) ?? null;
}

/** States some program supplier covers in this catalog. */
export function suppliedStates(control: CatalogControl): Set<string> {
  return new Set(control.suppliers.flatMap((supplier) => supplier.states));
}

type Area = { id: string; nationwide?: boolean; states?: string[] };

/**
 * Is a vendor shown to a buyer in `state` ("" = every state)? In a supplier's
 * state, only that supplier. With no state picked, a vendor is shown when it
 * serves at least one state no supplier covers, so a vendor that only serves
 * supplied states is not listed at all. `vendor` is undefined for a price whose
 * vendor is not in the listing (an older awarded bid): it shows wherever no
 * supplier is named.
 */
export function shownTo(
  control: CatalogControl,
  vendor: Area | undefined,
  vendorId: string,
  state: string,
): boolean {
  const isSupplier = control.suppliers.some((supplier) => supplier.vendorId === vendorId);
  if (state) {
    const supplier = supplierIn(control, state);
    if (supplier) return supplier.vendorId === vendorId;
    if (!vendor) return true;
    return Boolean(vendor.nationwide) || (vendor.states ?? []).includes(state);
  }
  if (isSupplier || !vendor) return true;
  const covered = suppliedStates(control);
  if (covered.size === 0) return true;
  const area = vendor.nationwide ? ALL_STATES : (vendor.states ?? []);
  return area.some((code) => !covered.has(code));
}

/** "Georgia, Florida, and 40 other states" for a supplier line. */
export function describeStates(states: string[], max = 4): string {
  const names = states.map((code) => US_STATES.find((state) => state.code === code)?.name ?? code);
  if (names.length >= ALL_STATES.length) return "every state";
  if (names.length <= max) {
    return names.length <= 2
      ? names.join(" and ")
      : `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;
  }
  const rest = names.length - (max - 1);
  return `${names.slice(0, max - 1).join(", ")}, and ${rest} other states`;
}

// ---------------------------------------------------------------------------
// Enrollment checks
// ---------------------------------------------------------------------------

export function closedMessage(categoryId: string, note = ""): string {
  const name = getSpendCategory(categoryId)?.name ?? categoryId;
  return `${name} is not taking new vendors right now.${note ? ` ${note}` : ""}`;
}

/**
 * The closed catalogs among `next` that `current` is not already in. Category
 * keys are "catalog/subcategory"; being in any subcategory of a catalog counts
 * as being in it, so a vendor already in a closed catalog can still adjust
 * which parts of it it serves.
 */
export function closedCatalogsAdded(
  controls: CatalogControls,
  current: string[],
  next: string[],
): string[] {
  const inNow = new Set(current.map((key) => key.split("/")[0] ?? ""));
  const added = new Set(
    next.map((key) => key.split("/")[0] ?? "").filter((id) => id && !inNow.has(id)),
  );
  return [...added].filter((id) => !isEnrollmentOpen(controls, id));
}

/** Throws with the first closed catalog a vendor would be joining. */
export async function assertTakingVendors(
  sql: Sql,
  current: string[],
  next: string[],
): Promise<void> {
  const controls = await readCatalogControls(sql);
  const closed = closedCatalogsAdded(controls, current, next);
  if (closed.length) {
    const first = closed[0]!;
    throw new Error(closedMessage(first, controlFor(controls, first).note));
  }
}

// ---------------------------------------------------------------------------
// Desk writes (staff only; the server function checks)
// ---------------------------------------------------------------------------

function oneLine(value: string | undefined, max: number) {
  return Array.from(value ?? "", (ch) =>
    ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 ? " " : ch,
  )
    .join("")
    .trim()
    .slice(0, max);
}

function rankedCategory(categoryId: string) {
  const category = getSpendCategory(categoryId);
  if (!category || !isRankedCategory(category))
    throw new Error("That catalog does not take vendors.");
  return category;
}

export async function setEnrollment(
  sql: Sql,
  input: { categoryId: string; enrollment: Enrollment; note?: string },
  by: string,
): Promise<void> {
  const category = rankedCategory(input.categoryId);
  const enrollment: Enrollment = input.enrollment === "closed" ? "closed" : "open";
  const note = oneLine(input.note, 300);
  await sql`
    insert into source_catalog_settings (category, enrollment, note, updated_by, updated_at)
    values (${category.id}, ${enrollment}, ${note}, ${by}, now())
    on conflict (category) do update set
      enrollment = excluded.enrollment, note = excluded.note,
      updated_by = excluded.updated_by, updated_at = now()
  `;
}

/**
 * Name a program supplier for a catalog in some states. The vendor must be
 * approved, in the catalog, and serve those states; two suppliers may not share
 * a state in one catalog (end the other first).
 */
export async function addSupplier(
  sql: Sql,
  input: { categoryId: string; vendorId: string; states: string[] | string; note?: string },
  by: string,
): Promise<string> {
  const category = rankedCategory(input.categoryId);
  const states = cleanStates(input.states);
  if (states.length === 0) throw new Error("Pick the states this vendor supplies.");
  const rows = await sql`
    select id, company, status, categories, states, nationwide from source_vendors where id = ${input.vendorId}
  `;
  const vendor = rows[0];
  if (!vendor) throw new Error("That vendor was not found.");
  const company = text(vendor.company);
  if (text(vendor.status) !== "approved")
    throw new Error(`Approve ${company} before naming it a supplier.`);
  if (!list(vendor.categories).some((key) => key.startsWith(`${category.id}/`))) {
    throw new Error(`${company} is not in the ${category.name} catalog.`);
  }
  const nationwide = vendor.nationwide === true || vendor.nationwide === "t";
  if (!nationwide) {
    const served = new Set(list(vendor.states));
    const outside = states.filter((code) => !served.has(code));
    if (outside.length)
      throw new Error(`${company} does not list ${outside.join(", ")} in where it serves.`);
  }
  const control = controlFor(await readCatalogControls(sql, category.id), category.id);
  for (const other of control.suppliers) {
    const shared = states.filter((code) => other.states.includes(code));
    if (shared.length) {
      throw new Error(
        `${other.company} already supplies ${shared.join(", ")} in this catalog. End that first.`,
      );
    }
  }
  const id = crypto.randomUUID();
  await sql`
    insert into source_catalog_suppliers (id, category, vendor_id, states, note, created_by)
    values (${id}, ${category.id}, ${input.vendorId}, ${JSON.stringify(states)}::jsonb, ${oneLine(input.note, 300)}, ${by})
  `;
  return id;
}

export async function endSupplier(sql: Sql, supplierId: string, by: string): Promise<void> {
  await sql`
    update source_catalog_suppliers set ended_at = now(), ended_by = ${by}
    where id = ${supplierId} and ended_at is null
  `;
}

/** Approved vendors and the catalogs they are in, for the desk's supplier picker. */
export async function supplierCandidates(sql: Sql) {
  const rows = await sql`
    select id, company, categories, states, nationwide from source_vendors
    where status = 'approved' order by lower(company)
  `;
  return rows.map((row) => ({
    id: text(row.id),
    company: text(row.company),
    catalogs: [...new Set(list(row.categories).map((key) => key.split("/")[0] ?? ""))].filter(
      Boolean,
    ),
    states: list(row.states),
    nationwide: row.nationwide === true || row.nationwide === "t",
  }));
}
