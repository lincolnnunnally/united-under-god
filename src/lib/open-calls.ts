import type { Sql } from "./db.ts";
import { getSpendCategory } from "./church-spend.ts";
import { closedMessage, controlFor, readCatalogControls } from "./catalog-slots.ts";
import { callItems } from "./open-call-catalog.ts";
import { requireAttestedContact, type PriceContact } from "./price-contact.ts";
import { cleanPrice, createBid, publishAward } from "./source-store.ts";
import { DEFAULT_TERM_MONTHS, isoDay, nextReference, termDates } from "./price-term.ts";
import { defaultPriceContact, itemSpecs } from "./vendor-store.ts";
import { needsCovenant } from "./vendor-terms.ts";
import { reopenPriceCheck } from "./vendor-vetting.ts";

/**
 * Open price calls (owner, 2026-12-02). One standing bid per catalog that any
 * program vendor may price. There is no single winner: every approved vendor's
 * prices go into the catalog, so each church, association, ministry, or person
 * chooses for themselves (a family-owned shop, the nearest one, the lowest price).
 *
 * Built on the existing bid pipeline: the call is a source_bid_requests row
 * (open_call), a vendor's prices are a source_quotes row with lines, and a
 * priced line from an approved vendor is awarded and published to the buying
 * book with publishAward, so it gets a program reference and price term like
 * any awarded price.
 *
 * Imported by node's test runner: relative imports, no framework code.
 */

/** The system user that opens calls and publishes open-call prices. */
export const OPEN_CALL_USER = "open-call";

export { callItems, openCallCategories, openCallPath, OPEN_CALL_PATH } from "./open-call-catalog.ts";

/** Items a vendor may add to one call beyond the catalog list: room for a toner line per cartridge model (owner, 2026-12-04). */
export const MAX_ADDED_ITEMS = 400;

function text(value: unknown) {
  return value === null || value === undefined ? "" : String(value);
}

function oneLine(value: string | undefined, max: number) {
  return Array.from(value ?? "", (ch) => (ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 ? " " : ch))
    .join("")
    .trim()
    .slice(0, max);
}

/**
 * The open call for a catalog, created on first use. Idempotent: the unique
 * index on (category) where open_call means a second caller reads the first
 * one's row instead of adding another.
 */
export async function ensureOpenCall(sql: Sql, categoryId: string): Promise<string> {
  const category = getSpendCategory(categoryId);
  if (!category) throw new Error("That catalog does not exist.");
  const items = callItems(category);
  if (items.length === 0) throw new Error("This catalog goes by introduction, not by price.");
  const found = await sql<{ id: string }>`
    select id from source_bid_requests where category = ${category.id} and open_call
  `;
  if (found[0]) {
    await syncCallItems(sql, found[0].id, items);
    return found[0].id;
  }
  const bidId = await createBid(
    sql,
    {
      title: `Open price call: ${category.name}`,
      summary:
        "Standing call for prices. Every approved vendor's prices are listed in the catalog; there is no single winner.",
      category: category.id,
      items: items.map((item) => ({ description: item.name, unit: item.unit, catalogItem: item.id })),
    },
    OPEN_CALL_USER,
  );
  try {
    await sql`update source_bid_requests set open_call = true where id = ${bidId}`;
  } catch (err) {
    // Another request opened the call first: keep theirs, drop this one.
    await sql`delete from source_bid_requests where id = ${bidId}`;
    const again = await sql<{ id: string }>`
      select id from source_bid_requests where category = ${category.id} and open_call
    `;
    if (again[0]) return again[0].id;
    throw err;
  }
  return bidId;
}

/**
 * Keep a standing call's list in step with the catalog (owner, 2026-12-04: the copier catalog
 * gained equipment, installation, and maintenance lines). New catalog items are added and renamed
 * ones take the catalog's name; an item the catalog dropped stays in the table (a saved price may
 * point at it) but readOpenCall no longer shows it. Vendor-added items are untouched.
 */
async function syncCallItems(sql: Sql, bidId: string, items: { id: string; name: string; unit: string }[]) {
  const rows = await sql<{ id: string; catalog_item: string; description: string; unit: string }>`
    select id, catalog_item, description, unit from source_bid_items where bid_id = ${bidId} and added_by_vendor = ''
  `;
  const have = new Map(rows.map((row) => [text(row.catalog_item), row]));
  const missing = items.filter((item) => !have.has(item.id));
  if (missing.length) {
    await sql`
      insert into source_bid_items (id, bid_id, description, quantity, unit, catalog_item, sort_order, added_by_vendor)
      select t.id, ${bidId}, t.description, '1', t.unit, t.catalog_item, t.sort_order, ''
      from unnest(
        ${missing.map(() => crypto.randomUUID())}::text[], ${missing.map((item) => item.name)}::text[],
        ${missing.map((item) => item.unit)}::text[], ${missing.map((item) => item.id)}::text[],
        ${missing.map((item) => items.indexOf(item))}::int[]
      ) as t(id, description, unit, catalog_item, sort_order)
    `;
  }
  for (const item of items) {
    const row = have.get(item.id);
    if (row && (text(row.description) !== item.name || text(row.unit) !== item.unit)) {
      await sql`update source_bid_items set description = ${item.name}, unit = ${item.unit} where id = ${text(row.id)}`;
    }
  }
}

export type OpenCallItem = {
  id: string;
  name: string;
  subcategory: string;
  unit: string;
  /** Extra details a buyer will want (from the spend list). */
  specs: string[];
  /** The vendor added this line; it is not on the catalog list. */
  added: boolean;
};

export type OpenCallLine = {
  itemId: string;
  product: string;
  sku: string;
  unitPrice: string;
  unit: string;
  minOrder: string;
  notes: string;
  /** The vendor's own public price for this item ('' if not given): vetting compares with it. */
  publicPrice?: string;
  /** Where that public price is posted: a link, or "our printed price list". */
  publicSource?: string;
};

export type OpenCallView = {
  bidId: string;
  /** The vendor's company, for the attestation line. */
  company: string;
  categoryId: string;
  categoryName: string;
  items: OpenCallItem[];
  /** This vendor's saved prices, or null before the first save. */
  quote: { lines: OpenCallLine[]; priceContact: PriceContact; updatedAt: string } | null;
  /** Prefill for the authorized price contact. */
  defaultContact: PriceContact;
  /** True when the vendor's prices go live as soon as they are saved. */
  live: boolean;
  /** Why this vendor cannot price this catalog (closed to new vendors), or "". */
  closed: string;
};

/**
 * The catalog is closed to new vendors (owner, 2026-12-04) and this vendor is
 * not in it yet: no category in it and no prices sent to it. The message, or "".
 */
async function closedToVendor(sql: Sql, categoryId: string, vendorId: string, hasQuote: boolean) {
  const control = controlFor(await readCatalogControls(sql, categoryId), categoryId);
  if (control.enrollment === "open" || hasQuote) return "";
  const rows = await sql`select categories from source_vendors where id = ${vendorId}`;
  const raw = rows[0]?.categories;
  const keys: string[] = Array.isArray(raw) ? raw.map(String) : typeof raw === "string" ? JSON.parse(raw || "[]") : [];
  if (keys.some((key) => key.startsWith(`${categoryId}/`))) return "";
  return closedMessage(categoryId, control.note);
}

/** Is this vendor's open-call pricing published straight away? Approved and on the current terms. */
async function vendorStanding(sql: Sql, vendorId: string) {
  const rows = await sql`select company, status, terms_version, contact_name, email, phone from source_vendors where id = ${vendorId}`;
  const row = rows[0];
  if (!row) throw new Error("Your vendor record was not found.");
  const status = text(row.status);
  if (status === "removed") throw new Error("This vendor account is closed.");
  return {
    company: text(row.company),
    contact: [text(row.contact_name), text(row.email), text(row.phone)].filter(Boolean).join(" · "),
    live: status === "approved" && !needsCovenant(text(row.terms_version)),
  };
}

export async function readOpenCall(sql: Sql, categoryId: string, vendorId: string): Promise<OpenCallView> {
  const category = getSpendCategory(categoryId);
  if (!category) throw new Error("That catalog does not exist.");
  const bidId = await ensureOpenCall(sql, category.id);
  const standing = await vendorStanding(sql, vendorId);
  const catalog = callItems(category);
  const subOf = new Map(catalog.map((item) => [item.id, item.subcategory]));
  const place = new Map(catalog.map((item, index) => [item.id, index]));
  // The catalog's current items in catalog order, then this vendor's own.
  const rows = (
    await sql`
      select * from source_bid_items where bid_id = ${bidId}
        and (added_by_vendor = '' or added_by_vendor = ${vendorId})
      order by sort_order, description
    `
  )
    .filter((row) => text(row.added_by_vendor) || place.has(text(row.catalog_item)))
    .sort((a, b) => (place.get(text(a.catalog_item)) ?? 1e6) - (place.get(text(b.catalog_item)) ?? 1e6));
  const quotes = await sql`select * from source_quotes where bid_id = ${bidId} and vendor_id = ${vendorId}`;
  const quote = quotes[0];
  const lines = quote ? await sql`select * from source_quote_lines where quote_id = ${text(quote.id)}` : [];
  const closed = await closedToVendor(sql, category.id, vendorId, Boolean(quote));
  return {
    bidId,
    closed,
    company: standing.company,
    categoryId: category.id,
    categoryName: category.name,
    items: rows.map((row) => ({
      id: text(row.id),
      name: text(row.description),
      subcategory: subOf.get(text(row.catalog_item)) ?? "Other items you offer",
      unit: text(row.unit),
      specs: itemSpecs(category.id, text(row.catalog_item)),
      added: Boolean(text(row.added_by_vendor)),
    })),
    quote: quote
      ? {
          lines: lines.map((row) => ({
            itemId: text(row.item_id),
            product: text(row.product),
            sku: text(row.sku),
            unitPrice: text(row.unit_price),
            unit: text(row.unit),
            minOrder: text(row.min_order),
            notes: text(row.notes),
            publicPrice: text(row.public_price),
            publicSource: text(row.public_source),
          })),
          priceContact: {
            name: text(quote.price_contact_name),
            title: text(quote.price_contact_title),
            email: text(quote.price_contact_email),
            phone: text(quote.price_contact_phone),
          },
          updatedAt: quote.updated_at ? new Date(String(quote.updated_at)).toISOString() : "",
        }
      : null,
    defaultContact: await defaultPriceContact(sql, vendorId),
    live: standing.live,
  };
}

export type OpenCallInput = {
  categoryId: string;
  /** Prices on catalog list items (by item id). */
  lines: (Partial<OpenCallLine> & { itemId: string })[];
  /** Items the vendor adds that the list does not have. */
  added?: (Partial<Omit<OpenCallLine, "itemId">> & { name: string })[];
  priceContact?: Partial<PriceContact>;
  attested?: boolean;
  ip?: string;
};

export type OpenCallResult = {
  quoteId: string;
  priced: number;
  /** Published to the catalog now (approved vendor on current terms). */
  published: number;
  /** Waiting for the vendor's approval. */
  waiting: boolean;
};

function cleanLine(line: Partial<OpenCallLine>) {
  return {
    product: oneLine(line.product, 160),
    sku: oneLine(line.sku, 80),
    unitPrice: cleanPrice(line.unitPrice ?? ""),
    unit: oneLine(line.unit, 40),
    minOrder: oneLine(line.minOrder, 80),
    notes: oneLine(line.notes, 400),
    publicPrice: cleanPrice(line.publicPrice ?? ""),
    publicSource: oneLine(line.publicSource, 400),
  };
}

/**
 * Save a vendor's prices for one catalog. Saving again revises them. Every
 * priced line is attested by the vendor's authorized price contact. An approved
 * vendor's lines are published at once; a pending vendor's wait for approval
 * (publishVendorOpenCalls). A price already published may go down during its
 * term but not up: the covenant says to honor the program price.
 */
export async function submitOpenCallPrices(
  sql: Sql,
  vendorId: string,
  input: OpenCallInput,
): Promise<OpenCallResult> {
  const category = getSpendCategory(input.categoryId);
  if (!category) throw new Error("That catalog does not exist.");
  const bidId = await ensureOpenCall(sql, category.id);
  const standing = await vendorStanding(sql, vendorId);
  const sent = await sql`select id from source_quotes where bid_id = ${bidId} and vendor_id = ${vendorId} limit 1`;
  const closed = await closedToVendor(sql, category.id, vendorId, sent.length > 0);
  if (closed) throw new Error(closed);

  const items = await sql<{ id: string; added_by_vendor: string }>`
    select id, added_by_vendor from source_bid_items where bid_id = ${bidId}
  `;
  const allowed = new Set(
    items.filter((row) => !row.added_by_vendor || row.added_by_vendor === vendorId).map((row) => row.id),
  );
  const lines = new Map<string, ReturnType<typeof cleanLine>>();
  for (const line of input.lines) {
    if (!allowed.has(line.itemId)) throw new Error("A price line does not belong to this catalog.");
    if (!lines.has(line.itemId)) lines.set(line.itemId, cleanLine(line));
  }

  const added = (input.added ?? [])
    .map((row) => ({ name: oneLine(row.name, 240), line: cleanLine(row) }))
    .filter((row) => row.name && row.line.unitPrice);
  const ownAdded = items.filter((row) => row.added_by_vendor === vendorId).length;
  if (ownAdded + added.length > MAX_ADDED_ITEMS) {
    throw new Error(`You can add up to ${MAX_ADDED_ITEMS} items of your own to a catalog.`);
  }
  if (![...lines.values()].some((line) => line.unitPrice) && added.length === 0) {
    throw new Error("Enter a price on at least one item.");
  }

  const attested = requireAttestedContact({ contact: input.priceContact, attested: input.attested }, standing.company);
  const price = attested.contact;
  const ip = (input.ip ?? "").slice(0, 80);

  const existing = await sql<{ id: string }>`
    select id from source_quotes where bid_id = ${bidId} and vendor_id = ${vendorId}
  `;
  let quoteId = existing[0]?.id ?? "";

  // Refuse a raise on a price that is published and still in its term, before writing anything.
  if (quoteId) {
    const published = await publishedLines(sql, quoteId);
    for (const [itemId, line] of lines) {
      const live = published.get(itemId);
      if (live && line.unitPrice && Number(line.unitPrice) > Number(live.unitPrice)) {
        throw new Error(
          `“${live.title}” is listed at $${live.unitPrice} through ${live.expiresOn}. You can lower a listed price, but not raise it before its term ends.`,
        );
      }
    }
  }

  // Items the vendor added become lines on the call, visible only to it until priced and published.
  // One statement for all of them: a toner list can run to hundreds of lines (owner, 2026-12-04).
  if (added.length) {
    const ids = added.map(() => crypto.randomUUID());
    await sql`
      insert into source_bid_items (id, bid_id, description, quantity, unit, catalog_item, sort_order, added_by_vendor)
      select t.id, ${bidId}, t.description, '1', t.unit, '', 1000, ${vendorId}
      from unnest(${ids}::text[], ${added.map((row) => row.name)}::text[], ${added.map((row) => row.line.unit)}::text[])
        as t(id, description, unit)
    `;
    added.forEach((row, index) => lines.set(ids[index], row.line));
  }

  if (quoteId) {
    await sql`
      update source_quotes set
        vendor_name = ${standing.company}, vendor_contact = ${standing.contact.slice(0, 240)},
        status = 'received', updated_at = now(),
        price_contact_name = ${price.name}, price_contact_title = ${price.title},
        price_contact_email = ${price.email}, price_contact_phone = ${price.phone},
        price_attestation = ${attested.attestation}, price_attested_at = ${new Date().toISOString()},
        price_attested_ip = ${ip}
      where id = ${quoteId}
    `;
  } else {
    quoteId = crypto.randomUUID();
    await sql`
      insert into source_quotes (
        id, bid_id, vendor_name, vendor_contact, notes, status, created_by, vendor_id, source,
        price_contact_name, price_contact_title, price_contact_email, price_contact_phone,
        price_attestation, price_attested_at, price_attested_ip
      ) values (
        ${quoteId}, ${bidId}, ${standing.company}, ${standing.contact.slice(0, 240)}, ${""},
        ${"received"}, ${vendorId}, ${vendorId}, ${"online"},
        ${price.name}, ${price.title}, ${price.email}, ${price.phone},
        ${attested.attestation}, ${new Date().toISOString()}, ${ip}
      )
    `;
  }

  const rows = [...lines];
  const column = (pick: (line: ReturnType<typeof cleanLine>) => string) => rows.map(([, line]) => pick(line));
  if (rows.length) {
    // What a pricing spot-check was made on; a change sends that check back to staff.
    const before = new Map(
      (
        await sql`
          select item_id, unit_price, public_price, public_source from source_quote_lines where quote_id = ${quoteId}
        `.catch((err: unknown) => {
          const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
          if (code !== "42703") throw err;
          return [];
        })
      ).map((row) => [text(row.item_id), `${text(row.unit_price)}|${text(row.public_price)}|${text(row.public_source)}`]),
    );
    const changed = rows.some(
      ([itemId, line]) => (before.get(itemId) ?? "||") !== `${line.unitPrice}|${line.publicPrice}|${line.publicSource}`,
    );
    await sql`
      insert into source_quote_lines (id, quote_id, item_id, unit_price, notes, product, sku, unit, min_order)
      select t.id, ${quoteId}, t.item_id, t.unit_price, t.notes, t.product, t.sku, t.unit, t.min_order
      from unnest(
        ${rows.map(() => crypto.randomUUID())}::text[], ${rows.map(([itemId]) => itemId)}::text[],
        ${column((line) => line.unitPrice)}::text[], ${column((line) => line.notes)}::text[],
        ${column((line) => line.product)}::text[], ${column((line) => line.sku)}::text[],
        ${column((line) => line.unit)}::text[], ${column((line) => line.minOrder)}::text[]
      ) as t(id, item_id, unit_price, notes, product, sku, unit, min_order)
      on conflict (quote_id, item_id) do update set
        unit_price = excluded.unit_price, notes = excluded.notes, product = excluded.product,
        sku = excluded.sku, unit = excluded.unit, min_order = excluded.min_order
    `;
    // Public prices (0023), written separately so a save still works before that migration.
    await sql`
      update source_quote_lines l set public_price = t.public_price, public_source = t.public_source
      from unnest(
        ${rows.map(([itemId]) => itemId)}::text[],
        ${column((line) => line.publicPrice)}::text[],
        ${column((line) => line.publicSource)}::text[]
      ) as t(item_id, public_price, public_source)
      where l.quote_id = ${quoteId} and l.item_id = t.item_id
    `.catch((err: unknown) => {
      const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
      if (code !== "42703") throw err;
    });
    if (changed) await reopenPriceCheck(sql, vendorId);
  }

  const priced = [...lines.values()].filter((line) => line.unitPrice).length;
  const count = standing.live ? await publishQuote(sql, quoteId) : 0;
  return { quoteId, priced, published: count, waiting: !standing.live };
}

async function publishedLines(sql: Sql, quoteId: string) {
  const rows = await sql`
    select a.item_id, b.title, b.unit_price, coalesce(to_jsonb(b) ->> 'expires_on', '') as expires_on
    from source_awards a join source_buying_book b on b.award_id = a.id
    where a.quote_id = ${quoteId}
  `;
  const today = new Date().toISOString().slice(0, 10);
  return new Map(
    rows
      .filter((row) => !text(row.expires_on) || text(row.expires_on) >= today)
      .map((row) => [
        text(row.item_id),
        { title: text(row.title), unitPrice: text(row.unit_price), expiresOn: text(row.expires_on) },
      ]),
  );
}

/**
 * The email to the owner when a vendor saves prices in an open call (owner, 2026-12-03: dealer
 * executives are being written to, and their responses must not wait unseen). A save by a vendor
 * still under review needs the owner to approve the company before anything is listed.
 */
export function openCallPricesNotice(
  view: Pick<OpenCallView, "company" | "categoryId" | "categoryName">,
  result: Pick<OpenCallResult, "priced" | "published" | "waiting">,
  contact: PriceContact,
  added = 0,
) {
  const listed = result.published > 0;
  return {
    subject: `${listed ? "Prices listed" : "Prices to review"}: ${view.company}, ${view.categoryName.toLowerCase()}`,
    text: [
      `${view.company} saved ${result.priced} ${result.priced === 1 ? "price" : "prices"} in the ${view.categoryName} catalog.`,
      added > 0 ? `${added} of them are items they added that are not in our list yet.` : "",
      listed
        ? `${result.published} ${result.published === 1 ? "is" : "are"} listed now.`
        : result.waiting
          ? "Nothing is listed until the company is approved. Approve it on the desk: https://www.unitedundergod.org/buying/desk"
          : "",
      "",
      `Authorized price contact: ${[contact.name, contact.title, contact.email, contact.phone].filter(Boolean).join(" · ")}`,
      listed ? `See them in the catalog: https://www.unitedundergod.org/buying/${view.categoryId}` : "",
    ]
      .filter((line, index, all) => line !== "" || all[index - 1] !== "")
      .join("\n"),
  };
}

/** What a buyer reads under the price: the vendor's own product, item number, and minimum. */
export function lineNotes(line: { product: string; sku: string; minOrder: string; notes: string }): string {
  return [
    line.product,
    line.sku ? `Item # ${line.sku}` : "",
    line.minOrder ? `Minimum order: ${line.minOrder}` : "",
    line.notes,
  ]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 800);
}

/**
 * Award and publish every priced line of one open-call quote. Several vendors
 * may hold an award on the same item (no single winner). A line already in the
 * book is updated in place (same reference and term); a cleared price is taken
 * off the catalog. Returns how many lines are listed.
 */
export async function publishQuote(sql: Sql, quoteId: string): Promise<number> {
  const lines = await sql`
    select l.item_id, l.unit_price, l.notes, l.product, l.sku, l.unit, l.min_order, i.unit as item_unit
    from source_quote_lines l join source_bid_items i on i.id = l.item_id
    where l.quote_id = ${quoteId}
  `;
  let listed = 0;
  for (const row of lines) {
    const itemId = text(row.item_id);
    const awards = await sql<{ id: string }>`
      select id from source_awards where item_id = ${itemId} and quote_id = ${quoteId}
    `;
    if (!text(row.unit_price).trim()) {
      // No price any more: take this vendor's line off the catalog.
      for (const award of awards) await sql`delete from source_awards where id = ${award.id}`;
      continue;
    }
    let awardId = awards[0]?.id ?? "";
    if (!awardId) {
      awardId = crypto.randomUUID();
      await sql`
        insert into source_awards (id, item_id, quote_id, awarded_by)
        values (${awardId}, ${itemId}, ${quoteId}, ${OPEN_CALL_USER})
      `;
    }
    const bookId = await publishAward(sql, awardId, OPEN_CALL_USER);
    await renewIfEnded(sql, bookId, quoteId);
    const notes = lineNotes({
      product: text(row.product),
      sku: text(row.sku),
      minOrder: text(row.min_order),
      notes: text(row.notes),
    });
    await sql`
      update source_buying_book set
        unit_price = ${text(row.unit_price)},
        unit = ${text(row.unit) || text(row.item_unit)},
        notes = ${notes}
      where id = ${bookId}
    `;
    listed += 1;
  }
  return listed;
}

/**
 * A listed price whose term has ended, priced again by the vendor: start a new
 * term with a new reference and the quote's current price contact, and keep
 * the ended term in source_book_history (as publishUpdatedPrices does).
 */
async function renewIfEnded(sql: Sql, bookId: string, quoteId: string, today = isoDay()) {
  const rows = await sql`
    select b.*, coalesce(r.price_term_months, ${DEFAULT_TERM_MONTHS}) as bid_term
    from source_buying_book b left join source_bid_requests r on r.id = b.bid_id
    where b.id = ${bookId}
  `;
  const book = rows[0];
  const ends = text(book?.expires_on);
  if (!book || !ends || ends >= today) return;
  await sql`
    insert into source_book_history (
      id, book_id, reference_code, unit_price, effective_on, expires_on,
      price_contact_name, price_contact_title, price_contact_email, price_contact_phone,
      reason, changed_by
    ) values (
      ${crypto.randomUUID()}, ${bookId}, ${text(book.reference_code)}, ${text(book.unit_price)},
      ${text(book.effective_on)}, ${ends}, ${text(book.price_contact_name)}, ${text(book.price_contact_title)},
      ${text(book.price_contact_email)}, ${text(book.price_contact_phone)}, ${"updated"}, ${OPEN_CALL_USER}
    )
  `;
  const months = Number(book.bid_term) || DEFAULT_TERM_MONTHS;
  const term = termDates(today, months);
  const code = await nextReference(sql, Number(term.effectiveOn.slice(0, 4)));
  const quotes = await sql`select * from source_quotes where id = ${quoteId}`;
  const quote = quotes[0];
  await sql`
    update source_buying_book set
      reference_code = ${code}, effective_on = ${term.effectiveOn}, expires_on = ${term.expiresOn},
      term_months = ${months},
      price_contact_name = ${text(quote?.price_contact_name)}, price_contact_title = ${text(quote?.price_contact_title)},
      price_contact_email = ${text(quote?.price_contact_email)}, price_contact_phone = ${text(quote?.price_contact_phone)}
    where id = ${bookId}
  `;
}

/**
 * Publish everything a vendor priced in open calls. Called when the owner
 * approves the vendor and when the vendor accepts the current terms (and safe
 * to call again): until both are true its prices wait.
 */
export async function publishVendorOpenCalls(sql: Sql, vendorId: string): Promise<number> {
  const standing = await vendorStanding(sql, vendorId);
  if (!standing.live) return 0;
  const quotes = await sql<{ id: string }>`
    select q.id from source_quotes q join source_bid_requests r on r.id = q.bid_id
    where q.vendor_id = ${vendorId} and r.open_call
  `;
  let total = 0;
  for (const quote of quotes) total += await publishQuote(sql, quote.id);
  return total;
}

/** How many vendors have priced each catalog's open call, for the /buying/prices index. */
export async function openCallCounts(sql: Sql): Promise<Map<string, number>> {
  const rows = await sql`
    select r.category, count(distinct q.vendor_id)::int as vendors
    from source_bid_requests r join source_quotes q on q.bid_id = r.id
    where r.open_call and q.vendor_id <> ''
    group by r.category
  `;
  return new Map(rows.map((row) => [text(row.category), Number(row.vendors) || 0]));
}
