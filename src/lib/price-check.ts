import type { Sql } from "./db.ts";
import { SPEND_CATEGORIES, isLicensed, type SpendItem } from "./church-spend.ts";
import { ORG_KINDS, orgKindOf, type NeedInput, type OrgKind } from "./church-needs.ts";
import { cleanPrice, listBook, type PublicBookEntry } from "./source-store.ts";
import { TOKEN_SHAPE, newInviteToken } from "./vendor-store.ts";

/**
 * Price check (owner, 2026-12-04): "people and offices and churches ... you're
 * paying way too much and they have no idea that they could be getting a
 * better price." A church, ministry, or Christian-owned business tells us
 * what it buys, from whom, and what it pays, and sees line by line how that
 * compares with the program prices in the buying book.
 *
 *   * Paying more than a program price: we show the lower price and how to get
 *     it (the vendor, its price contact, and the program reference).
 *   * A good price: we say so. With the agreement the person ticked, the desk
 *     may ask that supplier to offer it to other churches through the program.
 *   * No program price yet: one click turns the line into a need, and the need
 *     flow (church-needs.ts) asks suppliers to quote on it.
 *
 * The comparison is read live from listBook every time the page opens, so a
 * line with no program price today shows the saving once one is published.
 * Nothing here invents a price: every figure is either what the person typed
 * or a current price in the buying book.
 *
 * Imported by node's test runner: relative imports, no framework code. Mail
 * builders return text; nothing here sends on its own.
 */

export const PRICE_CHECK_PATH = "/buying/price-check";

export function priceCheckLinkPath(token: string) {
  return `${PRICE_CHECK_PATH}/${token}`;
}

/** At most this many checks from one IP address in an hour. */
export const PRICE_CHECK_IP_LIMIT = 5;

/** At most this many lines on one check. */
export const MAX_CHECK_LINES = 25;

// ---------------------------------------------------------------------------
// Words (the form, the private page and the email all use these)
// ---------------------------------------------------------------------------

/** What sharing means, said before anyone types a price (owner, 2026-12-04). */
export function sharingPromise(noun = "church"): string[] {
  return [
    `What you share helps other churches. Your prices, without your ${noun}’s name, show us where churches pay too much and what a fair price is.`,
    "If you pay more than a program price, we show you the lower price and how to get it.",
    "If you already have a good price, we may ask your supplier to offer it to other churches through the program.",
    `We never name your ${noun} or tell anyone what you pay.`,
  ];
}

/** The box a person ticks to send a check. */
export function agreementText(noun = "church") {
  return `I understand that what I share helps other churches, and that if our price is good, United Under God may ask our supplier to offer it to other churches. Our ${noun}’s name and what we pay stay private.`;
}

/** How often, for the yearly figure. Ids are church-spend FREQUENCIES. */
export const HOW_OFTEN = [
  { id: "weekly", label: "Every week", perYear: 52 },
  { id: "monthly", label: "Every month", perYear: 12 },
  { id: "quarterly", label: "Every three months", perYear: 4 },
  { id: "twice a year", label: "Twice a year", perYear: 2 },
  { id: "annual", label: "Once a year", perYear: 1 },
  { id: "as needed", label: "Now and then", perYear: 0 },
] as const;

export function howOftenLabel(id: string) {
  return HOW_OFTEN.find((row) => row.id === id)?.label ?? "";
}

function perYearOf(id: string) {
  return HOW_OFTEN.find((row) => row.id === id)?.perYear ?? 0;
}

// ---------------------------------------------------------------------------
// What can be checked
// ---------------------------------------------------------------------------

export type CheckItem = {
  id: string;
  name: string;
  unit: string;
  categoryId: string;
  categoryName: string;
  /**
   * The price depends on the exact model (a toner cartridge, a copier), so a
   * line is compared only with program prices for the same model.
   */
  byModel: boolean;
};

export type CheckCategory = { id: string; name: string; items: CheckItem[] };

const BY_MODEL_SPEC = /one line per cartridge model|^(printer )?make and model$/i;

function byModel(item: SpendItem, subSpecs: string[] = []) {
  return [...(item.specs ?? []), ...subSpecs].some((spec) => BY_MODEL_SPEC.test(spec.trim()));
}

/**
 * Everything a price can be compared on: catalog items and recurring service
 * contracts. Quoted projects (every building differs) and items bought only by
 * introduction (insurance, licensed services) are left out.
 */
export function checkCategories(): CheckCategory[] {
  return SPEND_CATEGORIES.map((category) => ({
    id: category.id,
    name: category.name,
    items: category.subcategories
      .filter((sub) => !isLicensed(category, sub))
      .flatMap((sub) =>
        sub.items
          .filter((item) => item.model === "catalog" || item.model === "contract")
          .map((item) => ({
            id: item.id,
            name: item.name,
            unit: item.unit,
            categoryId: category.id,
            categoryName: category.name,
            byModel: byModel(item, sub.specs),
          })),
      ),
  })).filter((category) => category.items.length > 0);
}

const ITEMS = new Map(
  checkCategories().flatMap((category) => category.items.map((item) => [item.id, item])),
);

export function checkItem(id: string): CheckItem | undefined {
  return ITEMS.get(id);
}

// ---------------------------------------------------------------------------
// Matching a line to program prices
// ---------------------------------------------------------------------------

/**
 * Model numbers in a product name: "HP 58A" → 58A, "Brother TN-760" → TN760
 * (and TN, 760 joined), "CF258A" → CF258A. A token has a digit and is at least
 * three characters. Words without a digit (brands, colors) are not models.
 */
export function modelTokens(text: string): string[] {
  const words = text
    .toUpperCase()
    .split(/[^A-Z0-9-]+/)
    .filter(Boolean);
  const out = new Set<string>();
  const keep = (token: string) => {
    if (token.length >= 3 && /\d/.test(token)) out.add(token);
  };
  words.forEach((word, index) => {
    keep(word.replace(/-/g, ""));
    for (const part of word.split("-")) keep(part);
    const next = words[index + 1];
    // "TN 760" and "TN-760" are the same cartridge.
    if (next && /^[A-Z]+$/.test(word) && /^\d/.test(next)) keep(`${word}${next.replace(/-/g, "")}`);
  });
  return [...out];
}

function sameUnit(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function cents(n: number) {
  return Math.round(n * 100) / 100;
}

export type ProgramPrice = {
  title: string;
  vendorName: string;
  unitPrice: number;
  unit: string;
  referenceCode: string;
  goodThrough: string;
  priceContact: { name: string; title: string; email: string; phone: string };
  covenant: boolean;
};

export type CheckVerdict = "over" | "good" | "none" | "need_model";

export type LineResult = {
  verdict: CheckVerdict;
  /** The lowest current program price that matches, or null. */
  program: ProgramPrice | null;
  /** How many current program prices matched. */
  matches: number;
  /** Per unit, and as a share of what they pay (only when verdict is over). */
  savingsPerUnit: number;
  savingsPercent: number;
  /** Over a year, when how many and how often are both known (only when over). */
  savingsPerYear: number | null;
};

export type CompareLine = {
  category: string;
  catalogItem: string;
  description: string;
  unit: string;
  unitPrice: string;
  quantity: string;
  frequency: string;
};

function toProgram(entry: PublicBookEntry): ProgramPrice {
  return {
    title: entry.title,
    vendorName: entry.vendorName,
    unitPrice: Number(entry.unitPrice),
    unit: entry.unit,
    referenceCode: entry.referenceCode,
    goodThrough: entry.goodThrough,
    priceContact: entry.priceContact,
    covenant: entry.covenant,
  };
}

/**
 * One line against the buying book. Only current prices in the same unit
 * count. A by-model item (toner, copiers) matches only a program price that
 * names the same model; without a model number it is not compared at all,
 * because one cartridge's price says nothing about another's.
 */
export function compareLine(line: CompareLine, entries: PublicBookEntry[]): LineResult {
  const empty: LineResult = {
    verdict: "none",
    program: null,
    matches: 0,
    savingsPerUnit: 0,
    savingsPercent: 0,
    savingsPerYear: null,
  };
  const paid = Number(line.unitPrice);
  const item = checkItem(line.catalogItem);
  if (!item || !(paid > 0)) return empty;

  const current = entries.filter(
    (entry) =>
      entry.priceStatus === "current" &&
      Number(entry.unitPrice) > 0 &&
      sameUnit(entry.unit, line.unit),
  );
  let candidates: PublicBookEntry[];
  if (item.byModel) {
    const wanted = modelTokens(line.description);
    if (wanted.length === 0) return { ...empty, verdict: "need_model" };
    candidates = current.filter((entry) => {
      const sameItem =
        entry.catalogItem === item.id ||
        (entry.catalogItem === "" && entry.category === item.categoryId);
      if (!sameItem) return false;
      const have = new Set(modelTokens(entry.title));
      return wanted.some((token) => have.has(token));
    });
  } else {
    candidates = current.filter((entry) => entry.catalogItem === item.id);
  }
  if (candidates.length === 0) return empty;

  const best = candidates.reduce((low, entry) =>
    Number(entry.unitPrice) < Number(low.unitPrice) ? entry : low,
  );
  const program = toProgram(best);
  if (paid <= program.unitPrice) {
    return { ...empty, verdict: "good", program, matches: candidates.length };
  }
  const perUnit = cents(paid - program.unitPrice);
  const quantity = Number(line.quantity);
  const times = perYearOf(line.frequency);
  return {
    verdict: "over",
    program,
    matches: candidates.length,
    savingsPerUnit: perUnit,
    savingsPercent: Math.round((perUnit / paid) * 100),
    savingsPerYear: quantity > 0 && times > 0 ? cents(perUnit * quantity * times) : null,
  };
}

export type CheckSummary = {
  lines: number;
  over: number;
  good: number;
  /** No program price yet, or a by-model line without a model number. */
  open: number;
  /** Sum of the yearly savings that could be worked out. */
  perYear: number;
  /** Lines paying too much whose yearly saving could not be worked out. */
  overWithoutYear: number;
};

export function summarize(results: LineResult[]): CheckSummary {
  const over = results.filter((row) => row.verdict === "over");
  return {
    lines: results.length,
    over: over.length,
    good: results.filter((row) => row.verdict === "good").length,
    open: results.filter((row) => row.verdict === "none" || row.verdict === "need_model").length,
    perYear: cents(over.reduce((sum, row) => sum + (row.savingsPerYear ?? 0), 0)),
    overWithoutYear: over.filter((row) => row.savingsPerYear === null).length,
  };
}

// ---------------------------------------------------------------------------
// Cleaning what was sent
// ---------------------------------------------------------------------------

export type PriceCheckLineInput = {
  catalogItem?: string;
  description?: string;
  supplier?: string;
  unitPrice?: string;
  unit?: string;
  quantity?: string;
  frequency?: string;
};

export type PriceCheckInput = {
  orgKind?: string;
  orgName: string;
  contactName: string;
  email: string;
  phone?: string;
  city: string;
  state: string;
  zip?: string;
  /** The sharing agreement box. Required. */
  agreed: boolean;
  lines: PriceCheckLineInput[];
  /** Honeypot: people never see this field; a bot fills it. */
  hp?: string;
};

export type CleanLine = Required<Omit<PriceCheckLineInput, never>> & { category: string };

export type CleanPriceCheck = Omit<Required<PriceCheckInput>, "orgKind" | "lines" | "hp"> & {
  orgKind: OrgKind;
  lines: CleanLine[];
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function need(value: string | undefined, message: string, max: number) {
  const trimmed = (value ?? "").trim();
  if (!trimmed) throw new Error(message);
  if (trimmed.length > max) throw new Error("That is too long to store. Please shorten it.");
  return trimmed;
}

function optional(value: string | undefined, max: number) {
  const trimmed = (value ?? "").trim();
  if (trimmed.length > max) throw new Error("That is too long to store. Please shorten it.");
  return trimmed;
}

function blankLine(line: PriceCheckLineInput) {
  return (
    !(line.catalogItem ?? "").trim() &&
    !(line.description ?? "").trim() &&
    !(line.unitPrice ?? "").trim()
  );
}

function cleanLine(line: PriceCheckLineInput, number: number): CleanLine {
  const where = `Line ${number}`;
  const id = (line.catalogItem ?? "").trim();
  const item = id ? checkItem(id) : undefined;
  if (id && !item)
    throw new Error(`${where}: pick what you buy from the list, or choose Something else.`);
  let description = optional(line.description, 160);
  if (item?.byModel && modelTokens(description).length === 0) {
    throw new Error(
      `${where}: add the model, like “HP 58A” or “Brother TN-760”. Prices depend on the exact model.`,
    );
  }
  if (!description) {
    if (!item) throw new Error(`${where}: tell us what you buy.`);
    description = item.name;
  }
  let unitPrice: string;
  try {
    unitPrice = cleanPrice(line.unitPrice ?? "");
  } catch {
    throw new Error(`${where}: enter the price like 42.50.`);
  }
  if (!unitPrice || !(Number(unitPrice) > 0)) throw new Error(`${where}: enter what you pay.`);
  const unit = item ? item.unit : optional(line.unit, 40) || "each";
  const quantity = optional(line.quantity, 20).replace(/,/g, "");
  if (quantity && !(Number(quantity) > 0 && Number(quantity) <= 1_000_000)) {
    throw new Error(`${where}: enter how many as a number, or leave it blank.`);
  }
  const frequency = optional(line.frequency, 40);
  if (frequency && !HOW_OFTEN.some((row) => row.id === frequency)) {
    throw new Error(`${where}: choose how often from the list.`);
  }
  return {
    category: item?.categoryId ?? "",
    catalogItem: item?.id ?? "",
    description,
    supplier: optional(line.supplier, 120),
    unitPrice,
    unit,
    quantity,
    frequency,
  };
}

/** Every rule for a sent check. Throws a sentence the person can act on. */
export function cleanPriceCheck(input: PriceCheckInput): CleanPriceCheck {
  const kind = (input.orgKind ?? "").trim();
  if (kind && !(kind in ORG_KINDS)) throw new Error("Choose who you are checking prices for.");
  const orgKind = orgKindOf(kind);
  const noun = ORG_KINDS[orgKind].noun;
  const lines = (input.lines ?? []).filter((line) => !blankLine(line));
  if (lines.length === 0) throw new Error("Add at least one thing you buy and what you pay.");
  if (lines.length > MAX_CHECK_LINES) {
    throw new Error(`Check up to ${MAX_CHECK_LINES} things at a time.`);
  }
  const clean = lines.map((line, index) => cleanLine(line, index + 1));
  const orgName = need(input.orgName, `Enter your ${noun}’s name.`, 160);
  const contactName = need(input.contactName, "Enter your name.", 120);
  const email = need(input.email, "Enter an email address.", 200).toLowerCase();
  if (!EMAIL.test(email)) throw new Error("Enter a working email address.");
  const phone = optional(input.phone, 40);
  if (phone && (phone.match(/\d/g) ?? []).length < 7) {
    throw new Error("Enter a working phone number, or leave it blank.");
  }
  const city = need(input.city, "Enter your city.", 120);
  const state = need(input.state, "Enter your state.", 40).toUpperCase();
  if (!/^[A-Z]{2}$/.test(state)) throw new Error("Enter your state as two letters, like GA.");
  const zip = optional(input.zip, 10);
  if (zip && !/^\d{5}(?:-\d{4})?$/.test(zip))
    throw new Error("Enter a ZIP like 30401, or leave it blank.");
  if (input.agreed !== true) {
    throw new Error("Please read how what you share is used, and tick the box to send.");
  }
  return {
    orgKind,
    orgName,
    contactName,
    email,
    phone,
    city,
    state,
    zip,
    agreed: true,
    lines: clean,
  };
}

// ---------------------------------------------------------------------------
// Saving and reading
// ---------------------------------------------------------------------------

export type SavedCheck = { id: string; token: string };

/**
 * Save a check. A filled honeypot saves nothing and returns null; the caller
 * answers as if it had. More than {@link PRICE_CHECK_IP_LIMIT} checks from one
 * IP address in an hour is refused.
 */
export async function createPriceCheck(
  sql: Sql,
  input: PriceCheckInput,
  meta: { ip: string; now?: Date },
): Promise<SavedCheck | null> {
  if ((input.hp ?? "").trim()) return null;
  const clean = cleanPriceCheck(input);
  const ip = meta.ip.slice(0, 80);
  const at = meta.now ?? new Date();
  if (ip) {
    const since = new Date(at.getTime() - 60 * 60 * 1000).toISOString();
    const recent = await sql<{ n: number }>`
      select count(*)::int as n from source_price_checks where ip = ${ip} and created_at > ${since}
    `;
    if (Number(recent[0]?.n ?? 0) >= PRICE_CHECK_IP_LIMIT) {
      throw new Error(
        "We have several price checks from here in the last hour. Please try again a little later, or email lincoln@unitedundergod.org.",
      );
    }
  }
  const id = crypto.randomUUID();
  const token = newInviteToken();
  const stamp = at.toISOString();
  await sql`
    insert into source_price_checks (
      id, token, org_kind, org_name, contact_name, email, phone, city, state, zip, agreed_at, ip, created_at
    ) values (
      ${id}, ${token}, ${clean.orgKind}, ${clean.orgName}, ${clean.contactName}, ${clean.email},
      ${clean.phone}, ${clean.city}, ${clean.state}, ${clean.zip}, ${stamp}, ${ip}, ${stamp}
    )
  `;
  const lines = clean.lines;
  await sql`
    insert into source_price_check_lines (
      id, check_id, sort_order, category, catalog_item, description, supplier, unit, unit_price,
      quantity, frequency, created_at
    )
    select t.id, ${id}, t.sort_order, t.category, t.catalog_item, t.description, t.supplier, t.unit,
      t.unit_price, t.quantity, t.frequency, ${stamp}
    from unnest(
      ${lines.map(() => crypto.randomUUID())}::text[], ${lines.map((_, index) => index)}::int[],
      ${lines.map((line) => line.category)}::text[], ${lines.map((line) => line.catalogItem)}::text[],
      ${lines.map((line) => line.description)}::text[], ${lines.map((line) => line.supplier)}::text[],
      ${lines.map((line) => line.unit)}::text[], ${lines.map((line) => line.unitPrice)}::text[],
      ${lines.map((line) => line.quantity)}::text[], ${lines.map((line) => line.frequency)}::text[]
    ) as t(id, sort_order, category, catalog_item, description, supplier, unit, unit_price, quantity, frequency)
  `;
  return { id, token };
}

function text(value: unknown) {
  return value === null || value === undefined ? "" : String(value);
}

function iso(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  return text(value);
}

export type CheckedLine = CompareLine & {
  id: string;
  supplier: string;
  itemName: string;
  /** The need this line became, when quotes were asked for ('' = not asked). */
  needId: string;
  result: LineResult;
};

export type PriceCheckView =
  | { state: "denied" }
  | {
      state: "open";
      orgKind: OrgKind;
      orgName: string;
      place: string;
      createdAt: string;
      lines: CheckedLine[];
      summary: CheckSummary;
      /**
       * How to order (the program reference and the vendor's price contact) is
       * included. False for a signed-out viewer: see viewForViewer.
       */
      canOrder: boolean;
    };

/**
 * The same gate as the catalogs (owner, 2026-12-02: prices and products are
 * public; how to order needs a free account). A signed-out viewer sees every
 * price, vendor name, and saving, but not the program reference or the price
 * contact.
 */
export function viewForViewer(view: PriceCheckView, canView: boolean): PriceCheckView {
  if (view.state !== "open" || canView) return view;
  return {
    ...view,
    canOrder: false,
    lines: view.lines.map((line) => ({
      ...line,
      result: line.result.program
        ? {
            ...line.result,
            program: {
              ...line.result.program,
              referenceCode: "",
              priceContact: { name: "", title: "", email: "", phone: "" },
            },
          }
        : line.result,
    })),
  };
}

async function linesOf(sql: Sql, checkIds: string[]) {
  if (checkIds.length === 0) return [];
  return sql`
    select * from source_price_check_lines where check_id = any(${checkIds}) order by check_id, sort_order
  `;
}

function checkedLine(row: Record<string, unknown>, entries: PublicBookEntry[]): CheckedLine {
  const line: CompareLine = {
    category: text(row.category),
    catalogItem: text(row.catalog_item),
    description: text(row.description),
    unit: text(row.unit),
    unitPrice: text(row.unit_price),
    quantity: text(row.quantity),
    frequency: text(row.frequency),
  };
  return {
    ...line,
    id: text(row.id),
    supplier: text(row.supplier),
    itemName: checkItem(line.catalogItem)?.name ?? "Something else",
    needId: text(row.need_id),
    result: compareLine(line, entries),
  };
}

async function checkByToken(sql: Sql, token: string) {
  if (!token || !TOKEN_SHAPE.test(token)) return null;
  const rows = await sql`select * from source_price_checks where token = ${token}`;
  return rows[0] ?? null;
}

/** The person's own check, compared with today's program prices. Nothing about anyone else. */
export async function readPriceCheckByToken(
  sql: Sql,
  token: string,
  options: { entries?: PublicBookEntry[] } = {},
): Promise<PriceCheckView> {
  const row = await checkByToken(sql, token);
  if (!row) return { state: "denied" };
  const entries = options.entries ?? (await listBook(sql));
  const lines = (await linesOf(sql, [text(row.id)])).map((line) => checkedLine(line, entries));
  return {
    state: "open",
    orgKind: orgKindOf(row.org_kind),
    orgName: text(row.org_name),
    place: `${text(row.city)}, ${text(row.state)}`,
    createdAt: iso(row.created_at),
    lines,
    summary: summarize(lines.map((line) => line.result)),
    canOrder: true,
  };
}

/**
 * Turn one line with no program price into a need to bid out. Returns the
 * need's input, ready for createNeed, built from the check's own contact so
 * the person types nothing again. Throws when the line is not this check's,
 * already has a need, or already has a program price.
 */
export async function needInputForLine(
  sql: Sql,
  input: { token: string; lineId: string },
): Promise<{ checkId: string; need: NeedInput }> {
  const row = await checkByToken(sql, input.token);
  if (!row) throw new Error("This link is not valid.");
  const lines = await sql`
    select * from source_price_check_lines where id = ${input.lineId} and check_id = ${text(row.id)}
  `;
  const line = lines[0];
  if (!line) throw new Error("That line is not on this price check.");
  if (text(line.need_id)) throw new Error("We are already getting quotes on this one.");
  const checked = checkedLine(line, await listBook(sql));
  if (checked.result.verdict === "over" || checked.result.verdict === "good") {
    throw new Error("This one already has a program price. It is shown above.");
  }
  const often = howOftenLabel(checked.frequency).toLowerCase();
  const amount = checked.quantity ? `${checked.quantity} ${checked.unit}` : "";
  return {
    checkId: text(row.id),
    need: {
      orgKind: orgKindOf(row.org_kind),
      churchName: text(row.org_name),
      contactName: text(row.contact_name),
      email: text(row.email),
      phone: text(row.phone),
      city: text(row.city),
      state: text(row.state),
      zip: text(row.zip),
      category: checked.category,
      title: checked.description.slice(0, 160),
      details: [
        "From a price check: a member buys this regularly and wants a program price.",
        amount && often ? `About ${amount}, ${often}.` : amount ? `About ${amount} at a time.` : "",
        `Priced per ${checked.unit}.`,
      ]
        .filter(Boolean)
        .join(" "),
      quantity: amount,
    },
  };
}

/** Record the need a line became. */
export async function linkLineToNeed(sql: Sql, lineId: string, needId: string) {
  await sql`update source_price_check_lines set need_id = ${needId} where id = ${lineId} and need_id = ''`;
}

// ---------------------------------------------------------------------------
// The desk
// ---------------------------------------------------------------------------

export type DeskCheck = {
  id: string;
  orgKind: OrgKind;
  orgName: string;
  contactName: string;
  email: string;
  phone: string;
  place: string;
  createdAt: string;
  lines: CheckedLine[];
  summary: CheckSummary;
};

/**
 * A supplier someone named on a line with a good price, or a line with no
 * program price yet: who the desk may ask to offer that price to other
 * churches. The desk sees who sent it; the supplier is never told.
 */
export type SupplierLead = {
  supplier: string;
  item: string;
  description: string;
  unitPrice: string;
  unit: string;
  state: string;
  verdict: CheckVerdict;
  checkId: string;
};

export type PriceChecksDesk = { checks: DeskCheck[]; leads: SupplierLead[] };

export async function readPriceChecksDesk(
  sql: Sql,
  options: { entries?: PublicBookEntry[]; limit?: number } = {},
): Promise<PriceChecksDesk> {
  const rows = await sql`
    select * from source_price_checks order by created_at desc limit ${options.limit ?? 200}
  `;
  const entries = options.entries ?? (await listBook(sql));
  const all = await linesOf(
    sql,
    rows.map((row) => text(row.id)),
  );
  const checks = rows.map((row): DeskCheck => {
    const lines = all
      .filter((line) => text(line.check_id) === text(row.id))
      .map((line) => checkedLine(line, entries));
    return {
      id: text(row.id),
      orgKind: orgKindOf(row.org_kind),
      orgName: text(row.org_name),
      contactName: text(row.contact_name),
      email: text(row.email),
      phone: text(row.phone),
      place: `${text(row.city)}, ${text(row.state)}`,
      createdAt: iso(row.created_at),
      lines,
      summary: summarize(lines.map((line) => line.result)),
    };
  });
  const leads = rows.flatMap((row) =>
    checks
      .find((check) => check.id === text(row.id))!
      .lines.filter((line) => line.supplier && line.result.verdict !== "over")
      .map((line) => ({
        supplier: line.supplier,
        item: line.itemName,
        description: line.description,
        unitPrice: line.unitPrice,
        unit: line.unit,
        state: text(row.state),
        verdict: line.result.verdict,
        checkId: text(row.id),
      })),
  );
  return { checks, leads };
}

// ---------------------------------------------------------------------------
// Mail
// ---------------------------------------------------------------------------

export function money(n: number | string) {
  const value = Number(n);
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** One line of the findings, in plain words. */
export function findingSentence(line: CheckedLine): string {
  const { result } = line;
  const paid = `${money(line.unitPrice)} per ${line.unit}`;
  if (result.verdict === "over" && result.program) {
    const year =
      result.savingsPerYear !== null ? `, about ${money(result.savingsPerYear)} a year` : "";
    return `${line.description}: you pay ${paid}. A program price is ${money(result.program.unitPrice)} from ${result.program.vendorName}. That is ${money(result.savingsPerUnit)} less per ${line.unit}${year}.`;
  }
  if (result.verdict === "good") {
    return `${line.description}: you pay ${paid}. That is as good as or better than every program price we have. Well done.`;
  }
  if (result.verdict === "need_model") {
    return `${line.description}: you pay ${paid}. Add the model so we can compare it.`;
  }
  return `${line.description}: you pay ${paid}. We do not have a program price for this yet. You can ask us to get it quoted.`;
}

export function summarySentence(summary: CheckSummary): string {
  if (summary.over === 0) {
    return summary.good > 0
      ? "Every price we could compare is already a good one."
      : "We do not have program prices for these yet. You can ask us to get them quoted.";
  }
  const things = summary.over === 1 ? "1 thing" : `${summary.over} things`;
  return summary.perYear > 0
    ? `You could pay less on ${things}: about ${money(summary.perYear)} a year${summary.overWithoutYear ? ", plus more we could not total" : ""}.`
    : `You could pay less on ${things}.`;
}

/** The person's email, with the private link and what we found today. */
export function priceCheckEmail(
  clean: Pick<CleanPriceCheck, "contactName" | "orgName" | "orgKind">,
  view: Extract<PriceCheckView, { state: "open" }>,
  token: string,
  siteUrl: string,
) {
  const noun = ORG_KINDS[clean.orgKind].noun;
  return {
    subject: `Your price check: ${summarySentence(view.summary).replace(/\.$/, "")}`,
    text: [
      `Hello ${clean.contactName},`,
      "",
      `Thank you for checking ${clean.orgName}’s prices. Here is what we found today:`,
      "",
      ...view.lines.map((line) => `- ${findingSentence(line)}`),
      "",
      summarySentence(view.summary),
      "",
      "Your private page shows how to get each lower price, and lets you ask us to get quotes on anything without a program price. It updates as new program prices come in:",
      `${siteUrl}${priceCheckLinkPath(token)}`,
      "",
      `Keep this link to yourself. We never name your ${noun} or tell anyone what you pay. What you shared helps other churches find a fair price.`,
      "",
      "Reply to this email with any questions.",
      "",
      "United Under God",
    ].join("\n"),
  };
}

function lineForStaff(line: CheckedLine) {
  const supplier = line.supplier ? ` from ${line.supplier}` : "";
  const how = [
    line.quantity ? `${line.quantity} ${line.unit}` : "",
    howOftenLabel(line.frequency).toLowerCase(),
  ]
    .filter(Boolean)
    .join(", ");
  return `- [${line.result.verdict}] ${line.itemName}: ${line.description}, ${money(line.unitPrice)} per ${line.unit}${supplier}${how ? ` (${how})` : ""}`;
}

/** The owner's notice for a new check (or one that did not save). */
export function priceCheckNotice(
  clean: CleanPriceCheck,
  meta: { id: string; saved: boolean; view?: Extract<PriceCheckView, { state: "open" }> },
) {
  const kind = ORG_KINDS[clean.orgKind];
  const lines = meta.view
    ? meta.view.lines.map(lineForStaff)
    : clean.lines.map(
        (line) =>
          `- ${checkItem(line.catalogItem)?.name ?? "Something else"}: ${line.description}, ${money(line.unitPrice)} per ${line.unit}${line.supplier ? ` from ${line.supplier}` : ""}`,
      );
  return {
    subject: `${meta.saved ? "" : "NOT SAVED: "}Price check: ${clean.orgName} (${clean.state}), ${clean.lines.length} ${clean.lines.length === 1 ? "item" : "items"}`,
    text: [
      meta.saved
        ? `A ${kind.noun} checked its prices. It is on the desk under Price checks: https://www.unitedundergod.org/buying/desk`
        : `A ${kind.noun} checked its prices, but it did not save. Everything they sent is below.`,
      meta.view ? summarySentence(meta.view.summary) : "",
      "",
      `${kind.label}: ${clean.orgName}`,
      `Contact: ${clean.contactName}`,
      `Email: ${clean.email}`,
      clean.phone ? `Phone: ${clean.phone}` : "",
      `Place: ${clean.city}, ${clean.state}${clean.zip ? ` ${clean.zip}` : ""}`,
      "",
      ...lines,
      "",
      "Good prices with a supplier named are leads: that supplier may be asked to offer the price to other churches. Never name this church to them.",
      "",
      `Check id: ${meta.id}`,
    ]
      .filter((line, index, all) => line !== "" || all[index - 1] !== "")
      .join("\n"),
  };
}

/** The engine inbox inquiry for a new check (forwardInquiryToDashboard's shape). */
export function priceCheckInquiry(clean: CleanPriceCheck, id: string) {
  return {
    id,
    kind: "buying",
    name: clean.contactName,
    email: clean.email,
    phone: clean.phone,
    organization: clean.orgName,
    city: `${clean.city}, ${clean.state}`,
    address: clean.zip,
    message: [
      `Checked prices (/buying/price-check) as a ${ORG_KINDS[clean.orgKind].noun}, ${clean.lines.length} ${clean.lines.length === 1 ? "item" : "items"}:`,
      ...clean.lines.map(
        (line) => `- ${line.description}: ${money(line.unitPrice)} per ${line.unit}`,
      ),
    ].join("\n"),
  };
}
