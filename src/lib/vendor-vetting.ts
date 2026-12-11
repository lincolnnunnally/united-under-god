import type { Sql } from "./db.ts";
import { needsCovenant } from "./vendor-terms.ts";

/**
 * Vetting and grading program vendors (owner, 2026-12-11): "we do not want to
 * blindly deny vendors. we want them. and we want them to offer pricing we will
 * be glad to approach our churches with ... we want to say we have worked to
 * help your church get better pricing and vetted the vendors."
 *
 * So nothing here turns a vendor away. Each check says what is still missing
 * and what the vendor can do about it, and the vendor sees the same list in its
 * portal. A vendor is "vetted" only when every check is met, including prices
 * that beat its own public prices by the bar below; only then do churches see
 * the Vetted mark.
 *
 * Staff decide the identity, reviews, references, insurance and price spot-check
 * checks (source_vendor_checks). The covenant check and the price comparison are
 * computed. AI research (vendor-research.server.ts) only gathers sources for
 * staff to read; it never sets a check.
 *
 * Imported by node's test runner and by the browser: relative imports, no
 * framework or server code.
 */

/** Program prices must average at least this far below the vendor's own public prices. */
export const PRICE_BAR = 0.1;

/** Public prices needed before the comparison counts (or every priced line, if fewer). */
export const MIN_COMPARED_ITEMS = 3;

export const PUBLIC_PRICE_ASK =
  "Add your public price beside each program price: what anyone pays you without United Under God. " +
  `Churches are told how much they save, and a vendor is marked Vetted when program prices average at least ${Math.round(PRICE_BAR * 100)}% below its public prices.`;

export type CheckState = "met" | "missing" | "concern" | "na";
export const CHECK_STATES: CheckState[] = ["met", "missing", "concern", "na"];

export type CheckKey = "identity" | "reviews" | "references" | "insurance" | "covenant" | "pricing";

/** The checks staff decide (the covenant check is computed; pricing is the staff spot-check). */
export const STAFF_CHECKS: CheckKey[] = ["identity", "reviews", "references", "insurance", "pricing"];

export type CheckDef = {
  key: CheckKey;
  label: string;
  points: number;
  /** What staff look for. */
  staff: string;
  /** What the vendor can do while this is not met. */
  vendor: string;
  /** Staff may mark it not applicable (insurance for software or shipped goods). */
  canSkip: boolean;
};

export const CHECKS: CheckDef[] = [
  {
    key: "identity",
    label: "A real, established business",
    points: 20,
    staff:
      "The website answers and matches the company; the domain is not brand new; an address and phone that check out; how long they have been in business.",
    vendor:
      "Make sure your profile has your website and phone, and tell us in your description how long you have been in business and where you are based.",
    canSkip: false,
  },
  {
    key: "reviews",
    label: "Independent reviews",
    points: 20,
    staff:
      "Reviews on sites the vendor does not control (Google, BBB, Capterra, trade sites), and no unanswered pattern of complaints.",
    vendor:
      "Send us links to reviews of your company on sites you do not run (Google, BBB, Capterra or your trade's directory). Reply to any email from us.",
    canSkip: false,
  },
  {
    key: "references",
    label: "Two church or nonprofit references",
    points: 15,
    staff: "Two churches or nonprofits the vendor served, called and confirmed.",
    vendor: "Name two churches or nonprofits you have served, with a contact person and phone or email, below.",
    canSkip: false,
  },
  {
    key: "insurance",
    label: "Insurance",
    points: 10,
    staff:
      "A current certificate of liability insurance for anyone who works on site. Mark not applicable for software or shipped goods.",
    vendor: "Email us a current certificate of liability insurance. Reply to any email from us.",
    canSkip: true,
  },
  {
    key: "covenant",
    label: "Vendor Covenant accepted",
    points: 5,
    staff: "The current Vendor Covenant, accepted in the portal.",
    vendor: "Accept the current Vendor Covenant at the top of your portal.",
    canSkip: false,
  },
  {
    key: "pricing",
    label: "Prices churches will be glad to hear",
    points: 30,
    staff: "Program prices below the vendor's own public prices by the bar, and a spot-check that the public prices are real.",
    vendor: PUBLIC_PRICE_ASK,
    canSkip: false,
  },
];

export function checkDef(key: string): CheckDef | undefined {
  return CHECKS.find((check) => check.key === key);
}

export type StoredCheck = {
  key: CheckKey;
  state: CheckState;
  note: string;
  sourceUrl: string;
  checkedBy: string;
  checkedAt: string;
};

export type PriceLine = {
  item: string;
  program: number;
  publicPrice: number;
  source: string;
};

export type PriceComparison = {
  /** Lines the vendor priced for the program. */
  priced: number;
  /** Lines that also carry a public price. */
  compared: number;
  needed: number;
  /** Average saving against the public price (0.12 = 12% below), over compared lines. */
  averageSaving: number;
  /** Compared lines priced above the public price. */
  above: PriceLine[];
  lines: PriceLine[];
  /** none: too few public prices yet; above: a line costs more than public; below_bar; meets. */
  verdict: "none" | "above" | "below_bar" | "meets";
};

function amount(raw: string): number {
  const value = Number(String(raw ?? "").replace(/[$,\s]/g, ""));
  return Number.isFinite(value) ? value : 0;
}

/** Compare a vendor's program prices with its own public prices. */
export function comparePrices(
  rows: { item: string; unitPrice: string; publicPrice: string; publicSource: string }[],
): PriceComparison {
  const priced = rows.filter((row) => amount(row.unitPrice) > 0);
  const lines: PriceLine[] = priced
    .filter((row) => amount(row.publicPrice) > 0)
    .map((row) => ({
      item: row.item,
      program: amount(row.unitPrice),
      publicPrice: amount(row.publicPrice),
      source: row.publicSource,
    }));
  const needed = Math.min(MIN_COMPARED_ITEMS, Math.max(priced.length, 1));
  const savings = lines.map((line) => (line.publicPrice - line.program) / line.publicPrice);
  const averageSaving = savings.length ? savings.reduce((sum, value) => sum + value, 0) / savings.length : 0;
  const above = lines.filter((line) => line.program > line.publicPrice);
  const verdict =
    lines.length < needed ? "none" : above.length ? "above" : averageSaving + 1e-9 < PRICE_BAR ? "below_bar" : "meets";
  return { priced: priced.length, compared: lines.length, needed, averageSaving, above, lines, verdict };
}

export type CheckResult = {
  key: CheckKey;
  label: string;
  state: CheckState;
  points: number;
  earned: number;
  /** One line staff and the vendor both read: what was found, or what is missing. */
  status: string;
  /** What the vendor can do next ('' when met). */
  next: string;
  note: string;
  sourceUrl: string;
};

export type VettingStage = "vetted" | "needs_better_pricing" | "in_vetting";

export const STAGE_LABELS: Record<VettingStage, string> = {
  vetted: "Vetted",
  needs_better_pricing: "Needs better pricing",
  in_vetting: "In vetting",
};

export type Vetting = {
  stage: VettingStage;
  /** 0 to 100 over the checks that apply. */
  score: number;
  grade: "A" | "B" | "C" | "";
  checks: CheckResult[];
  prices: PriceComparison;
  references: string;
};

export function letterGrade(score: number): Vetting["grade"] {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  return "";
}

function pct(value: number) {
  return `${Math.round(value * 100)}%`;
}

function priceStatus(prices: PriceComparison, verified: boolean): { state: CheckState; status: string; next: string; share: number } {
  const bar = pct(PRICE_BAR);
  if (prices.verdict === "none") {
    return {
      state: "missing",
      status: prices.priced
        ? `${prices.compared} of ${prices.needed} public prices given so far.`
        : "No program prices yet.",
      next: prices.priced
        ? `Add your public price beside at least ${prices.needed} of your program prices in your catalog prices.`
        : "Enter your program prices in your catalog prices, with your public price beside each.",
      share: 0,
    };
  }
  if (prices.verdict === "above") {
    const names = prices.above.slice(0, 3).map((line) => line.item).join(", ");
    return {
      state: "concern",
      status: `${prices.above.length} program ${prices.above.length === 1 ? "price is" : "prices are"} above your public price (${names}).`,
      next: "A church should never pay more through the program than on its own. Lower those program prices to at or below your public price.",
      share: 0,
    };
  }
  const share = Math.min(1, Math.max(0, prices.averageSaving) / PRICE_BAR);
  if (prices.verdict === "below_bar") {
    return {
      state: "concern",
      status: `Program prices average ${pct(prices.averageSaving)} below your public prices, on ${prices.compared} items.`,
      next: `Churches are glad to hear about savings of at least ${bar}. Lower the program price on the items churches buy most, or add volume pricing, to reach an average of ${bar} below your public prices.`,
      share,
    };
  }
  return verified
    ? {
        state: "met",
        status: `Program prices average ${pct(prices.averageSaving)} below public prices, on ${prices.compared} items, spot-checked.`,
        next: "",
        share,
      }
    : {
        state: "missing",
        status: `Program prices average ${pct(prices.averageSaving)} below your public prices. We are checking the public prices you gave.`,
        next: "Nothing for you to do: we are confirming your public prices.",
        share,
      };
}

/** The whole grade for one vendor, from stored checks and its prices. Pure. */
export function gradeVendor(args: {
  termsVersion: string;
  stored: StoredCheck[];
  prices: PriceComparison;
  references: string;
}): Vetting {
  const byKey = new Map(args.stored.map((check) => [check.key, check]));
  const checks: CheckResult[] = CHECKS.map((def) => {
    const stored = byKey.get(def.key);
    const note = stored?.note ?? "";
    const sourceUrl = stored?.sourceUrl ?? "";
    if (def.key === "covenant") {
      const met = Boolean(args.termsVersion) && !needsCovenant(args.termsVersion);
      return {
        key: def.key,
        label: def.label,
        state: met ? "met" : "missing",
        points: def.points,
        earned: met ? def.points : 0,
        status: met ? `Accepted (version ${args.termsVersion}).` : "Not accepted in its current version yet.",
        next: met ? "" : def.vendor,
        note,
        sourceUrl,
      };
    }
    if (def.key === "pricing") {
      const price = priceStatus(args.prices, stored?.state === "met");
      return {
        key: def.key,
        label: def.label,
        state: price.state,
        points: def.points,
        earned: Math.round(def.points * price.share),
        status: price.status,
        next: price.next,
        note,
        sourceUrl,
      };
    }
    let state: CheckState = stored?.state ?? "missing";
    if (state === "na" && !def.canSkip) state = "missing";
    if (def.key === "references" && state === "missing" && args.references.trim()) {
      return {
        key: def.key,
        label: def.label,
        state,
        points: def.points,
        earned: 0,
        status: "References given; we are calling them.",
        next: "Nothing for you to do: we are calling your references.",
        note,
        sourceUrl,
      };
    }
    return {
      key: def.key,
      label: def.label,
      state,
      points: def.points,
      earned: state === "met" ? def.points : 0,
      status:
        state === "met"
          ? "Confirmed."
          : state === "na"
            ? "Does not apply."
            : state === "concern"
              ? "We have a question about this."
              : "Not checked yet.",
      next: state === "met" || state === "na" ? "" : def.vendor,
      note,
      sourceUrl,
    };
  });
  const counted = checks.filter((check) => check.state !== "na");
  const possible = counted.reduce((sum, check) => sum + check.points, 0);
  const earned = counted.reduce((sum, check) => sum + check.earned, 0);
  const score = possible ? Math.round((earned / possible) * 100) : 0;
  const allMet = counted.every((check) => check.state === "met");
  const othersMet = counted.filter((check) => check.key !== "pricing").every((check) => check.state === "met");
  const pricing = checks.find((check) => check.key === "pricing")!;
  const stage: VettingStage = allMet
    ? "vetted"
    : othersMet && pricing.state === "concern"
      ? "needs_better_pricing"
      : "in_vetting";
  return { stage, score, grade: letterGrade(score), checks, prices: args.prices, references: args.references };
}

/** What a church sees: only a vetted vendor gets the mark and the saving. */
export type PublicVetting = { vetted: boolean; averageSaving: number; compared: number };

/**
 * The saving churches are told is figured from published program prices only
 * (the buying book a church can actually order from), never from prices still
 * waiting for staff. Until published prices meet the bar, a vetted vendor shows
 * the mark without a number.
 */
export function publicVetting(vetting: Vetting | undefined, published?: PriceComparison): PublicVetting {
  if (!vetting || vetting.stage !== "vetted") return { vetted: false, averageSaving: 0, compared: 0 };
  if (!published || published.verdict !== "meets") return { vetted: true, averageSaving: 0, compared: 0 };
  return { vetted: true, averageSaving: published.averageSaving, compared: published.compared };
}

/** What churches see for one vendor, from loaded inputs. */
export function publicVettingFor(vendor: { id: string; termsVersion: string }, inputs: VettingInputs): PublicVetting {
  return publicVetting(vettingFor(vendor, inputs), inputs.published.get(vendor.id));
}

export function savingSentence(item: PublicVetting): string {
  if (!item.vetted) return "";
  if (!item.compared) return "Vetted by United Under God: identity, reviews, references and pricing checked.";
  return `Vetted by United Under God. Published program prices average ${pct(item.averageSaving)} below this vendor's own public prices, on ${item.compared} items checked.`;
}

/** "example.com" from a website, for the domain-age lookup ('' when there is none). */
export function websiteDomain(website: string): string {
  const raw = String(website ?? "").trim();
  if (!raw) return "";
  try {
    const host = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase();
    const parts = host.replace(/^www\./, "").split(".").filter(Boolean);
    if (parts.length < 2) return "";
    // Two-part public suffixes we are likely to meet (co.uk, com.au).
    const twoPart = /^(co|com|org|net|gov|ac)\.[a-z]{2}$/.test(parts.slice(-2).join("."));
    return parts.slice(twoPart ? -3 : -2).join(".");
  } catch {
    return "";
  }
}

type AiPart = ResearchFindings["ai"];

function lastJsonObject(text: string): Record<string, unknown> | null {
  const end = text.lastIndexOf("}");
  if (end < 0) return null;
  // Walk back to the matching open brace of the final object.
  let depth = 0;
  for (let i = end; i >= 0; i -= 1) {
    const ch = text[i];
    if (ch === "}") depth += 1;
    else if (ch === "{") {
      depth -= 1;
      if (depth === 0) {
        try {
          const value = JSON.parse(text.slice(i, end + 1));
          return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/** The AI part of a research run, from the model's text (its last JSON object). */
export function aiFindingsFromText(text: string, sources: { title: string; url: string }[]): AiPart {
  const json = lastJsonObject(text);
  const str = (value: unknown) => String(value ?? "").trim().slice(0, 2000);
  if (!json) {
    return {
      ran: true,
      error: "",
      summary: str(text).slice(0, 1500),
      identity: "",
      reviews: "",
      publicPricing: "",
      concerns: [],
      sources: sources.slice(0, 20),
    };
  }
  return {
    ran: true,
    error: "",
    summary: str(json.summary),
    identity: str(json.identity),
    reviews: str(json.reviews),
    publicPricing: str(json.publicPricing),
    concerns: Array.isArray(json.concerns) ? json.concerns.map(str).filter(Boolean).slice(0, 10) : [],
    sources: sources.slice(0, 20),
  };
}

/** Whole days between two ISO times (0 when either is missing). */
export function ageInDays(fromIso: string, to = new Date()): number {
  const from = Date.parse(fromIso);
  if (!Number.isFinite(from)) return 0;
  return Math.max(0, Math.floor((to.getTime() - from) / 86_400_000));
}

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------

export type ResearchRow = {
  id: string;
  vendorId: string;
  model: string;
  findings: ResearchFindings;
  createdBy: string;
  createdAt: string;
};

export type ResearchSource = { title: string; url: string };

/** What one research run found. The automatic facts are always there; the AI part only when set up. */
export type ResearchFindings = {
  domain: string;
  domainCreated: string;
  domainAgeDays: number;
  websiteStatus: number;
  websiteError: string;
  ai: {
    ran: boolean;
    error: string;
    summary: string;
    identity: string;
    reviews: string;
    publicPricing: string;
    concerns: string[];
    sources: ResearchSource[];
  };
};

function text(value: unknown) {
  return String(value ?? "");
}

function iso(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  return value ? text(value) : "";
}

function tableMissing(err: unknown) {
  const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
  return code === "42P01" || code === "42703";
}

function cleanState(raw: string): CheckState {
  return (CHECK_STATES as string[]).includes(raw) ? (raw as CheckState) : "missing";
}

export type VettingInputs = {
  stored: Map<string, StoredCheck[]>;
  prices: Map<string, PriceComparison>;
  /** Published, unexpired program prices against the same public prices (what churches are told). */
  published: Map<string, PriceComparison>;
  references: Map<string, string>;
  research: Map<string, ResearchRow>;
  /** False until migrations/0023_vendor_vetting.sql is applied. */
  ready: boolean;
};

function parseFindings(raw: unknown): ResearchFindings {
  const value = (typeof raw === "string" ? JSON.parse(raw || "{}") : raw ?? {}) as Partial<ResearchFindings>;
  const ai = (value.ai ?? {}) as Partial<ResearchFindings["ai"]>;
  return {
    domain: text(value.domain),
    domainCreated: text(value.domainCreated),
    domainAgeDays: Number(value.domainAgeDays) || 0,
    websiteStatus: Number(value.websiteStatus) || 0,
    websiteError: text(value.websiteError),
    ai: {
      ran: Boolean(ai.ran),
      error: text(ai.error),
      summary: text(ai.summary),
      identity: text(ai.identity),
      reviews: text(ai.reviews),
      publicPricing: text(ai.publicPricing),
      concerns: Array.isArray(ai.concerns) ? ai.concerns.map(text) : [],
      sources: Array.isArray(ai.sources)
        ? ai.sources.map((source) => ({ title: text(source?.title), url: text(source?.url) })).filter((s) => s.url)
        : [],
    },
  };
}

/** Everything the grade needs, for some vendors (or all when ids is omitted). */
export async function readVettingInputs(sql: Sql, ids?: string[]): Promise<VettingInputs> {
  const empty: VettingInputs = {
    stored: new Map(),
    prices: new Map(),
    published: new Map(),
    references: new Map(),
    research: new Map(),
    ready: false,
  };
  const only = ids ?? [];
  const all = ids === undefined ? "all" : "";
  try {
    const checks = await sql`
      select * from source_vendor_checks where ${all} = 'all' or vendor_id = any(${only}::text[])
    `;
    const lines = await sql`
      select q.vendor_id, i.description, l.unit_price, l.public_price, l.public_source
      from source_quote_lines l
      join source_quotes q on q.id = l.quote_id
      join source_bid_items i on i.id = l.item_id
      where q.vendor_id <> '' and l.unit_price <> ''
        and (${all} = 'all' or q.vendor_id = any(${only}::text[]))
    `;
    const book = await sql`
      select q.vendor_id, b.title as description, b.unit_price, l.public_price, l.public_source,
        coalesce(to_jsonb(b) ->> 'expires_on', '') as expires_on
      from source_buying_book b
      join source_awards a on a.id = b.award_id
      join source_quote_lines l on l.quote_id = a.quote_id and l.item_id = a.item_id
      join source_quotes q on q.id = a.quote_id
      where q.vendor_id <> '' and b.unit_price <> ''
        and (${all} = 'all' or q.vendor_id = any(${only}::text[]))
    `;
    const refs = await sql`
      select id, vetting_references from source_vendors where ${all} = 'all' or id = any(${only}::text[])
    `;
    const research = await sql`
      select distinct on (vendor_id) * from source_vendor_research
      where ${all} = 'all' or vendor_id = any(${only}::text[])
      order by vendor_id, created_at desc
    `;
    const out: VettingInputs = { ...empty, ready: true };
    for (const row of checks) {
      const vendorId = text(row.vendor_id);
      const key = text(row.check_key) as CheckKey;
      if (!checkDef(key)) continue;
      const list = out.stored.get(vendorId) ?? [];
      list.push({
        key,
        state: cleanState(text(row.state)),
        note: text(row.note),
        sourceUrl: text(row.source_url),
        checkedBy: text(row.checked_by),
        checkedAt: iso(row.checked_at),
      });
      out.stored.set(vendorId, list);
    }
    const byVendor = new Map<string, { item: string; unitPrice: string; publicPrice: string; publicSource: string }[]>();
    for (const row of lines) {
      const vendorId = text(row.vendor_id);
      const list = byVendor.get(vendorId) ?? [];
      list.push({
        item: text(row.description),
        unitPrice: text(row.unit_price),
        publicPrice: text(row.public_price),
        publicSource: text(row.public_source),
      });
      byVendor.set(vendorId, list);
    }
    for (const [vendorId, list] of byVendor) out.prices.set(vendorId, comparePrices(list));
    const today = new Date().toISOString().slice(0, 10);
    const bookByVendor = new Map<string, { item: string; unitPrice: string; publicPrice: string; publicSource: string }[]>();
    for (const row of book) {
      const ends = text(row.expires_on);
      if (ends && ends < today) continue;
      const vendorId = text(row.vendor_id);
      const list = bookByVendor.get(vendorId) ?? [];
      list.push({
        item: text(row.description),
        unitPrice: text(row.unit_price),
        publicPrice: text(row.public_price),
        publicSource: text(row.public_source),
      });
      bookByVendor.set(vendorId, list);
    }
    for (const [vendorId, list] of bookByVendor) out.published.set(vendorId, comparePrices(list));
    for (const row of refs) out.references.set(text(row.id), text(row.vetting_references));
    for (const row of research) {
      out.research.set(text(row.vendor_id), {
        id: text(row.id),
        vendorId: text(row.vendor_id),
        model: text(row.model),
        findings: parseFindings(row.findings),
        createdBy: text(row.created_by),
        createdAt: iso(row.created_at),
      });
    }
    return out;
  } catch (err) {
    if (tableMissing(err)) return empty;
    throw err;
  }
}

/** The grade for one vendor from loaded inputs. */
export function vettingFor(vendor: { id: string; termsVersion: string }, inputs: VettingInputs): Vetting {
  return gradeVendor({
    termsVersion: vendor.termsVersion,
    stored: inputs.stored.get(vendor.id) ?? [],
    prices: inputs.prices.get(vendor.id) ?? comparePrices([]),
    references: inputs.references.get(vendor.id) ?? "",
  });
}

/** Staff decide one check. The covenant check is computed and cannot be set. */
export async function setVendorCheck(
  sql: Sql,
  args: { vendorId: string; key: string; state: string; note?: string; sourceUrl?: string; userId: string },
) {
  const def = checkDef(args.key);
  if (!def || !STAFF_CHECKS.includes(def.key)) throw new Error("That check is not one staff set.");
  if (!(CHECK_STATES as string[]).includes(args.state)) throw new Error("A check is met, missing, a concern, or not applicable.");
  if (args.state === "na" && !def.canSkip) throw new Error(`"${def.label}" applies to every vendor.`);
  const vendor = await sql`select id from source_vendors where id = ${args.vendorId}`;
  if (!vendor[0]) throw new Error("That vendor is not on the list.");
  const note = String(args.note ?? "").trim().slice(0, 2000);
  const sourceUrl = String(args.sourceUrl ?? "").trim().slice(0, 800);
  if (sourceUrl && !/^https?:\/\//i.test(sourceUrl)) throw new Error("A source link starts with https://");
  await sql`
    insert into source_vendor_checks (vendor_id, check_key, state, note, source_url, checked_by, checked_at)
    values (${args.vendorId}, ${def.key}, ${args.state}, ${note}, ${sourceUrl}, ${args.userId}, now())
    on conflict (vendor_id, check_key) do update set
      state = excluded.state, note = excluded.note, source_url = excluded.source_url,
      checked_by = excluded.checked_by, checked_at = excluded.checked_at
  `;
}

/**
 * A vendor changed the prices a pricing spot-check was made on: the check goes
 * back to staff. Returns true when a met check was reopened.
 */
export async function reopenPriceCheck(sql: Sql, vendorId: string): Promise<boolean> {
  try {
    const rows = await sql`
      update source_vendor_checks set state = 'missing',
        note = ${"Prices changed after the spot-check. Check the public prices again."},
        checked_by = '', checked_at = now()
      where vendor_id = ${vendorId} and check_key = 'pricing' and state = 'met'
      returning vendor_id
    `;
    return rows.length > 0;
  } catch (err) {
    if (tableMissing(err)) return false;
    throw err;
  }
}

/** The vendor names its references in the portal. */
export async function saveReferences(sql: Sql, vendorId: string, raw: string) {
  const value = String(raw ?? "").trim().slice(0, 2000);
  await sql`
    update source_vendors set vetting_references = ${value}, vetting_references_at = now(), updated_at = now()
    where id = ${vendorId}
  `;
}

export async function saveResearch(
  sql: Sql,
  args: { vendorId: string; model: string; findings: ResearchFindings; userId: string },
): Promise<string> {
  const id = crypto.randomUUID();
  await sql`
    insert into source_vendor_research (id, vendor_id, model, findings, created_by)
    values (${id}, ${args.vendorId}, ${args.model}, ${JSON.stringify(args.findings)}::jsonb, ${args.userId})
  `;
  return id;
}
