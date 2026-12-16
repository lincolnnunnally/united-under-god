import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { FeeDisclosure } from "@/components/fee-disclosure";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSpendCategory } from "@/lib/church-spend";
import { catalogControlsFn } from "@/lib/catalog-slot-actions";
import { closedMessage, controlFor, describeStates, type CatalogControl } from "@/lib/catalog-slots";
import { openCallCategories, openCallPath } from "@/lib/open-call-catalog";
import { readOpenCallFn, submitOpenCallFn } from "@/lib/open-call-actions";
import type { OpenCallView } from "@/lib/open-calls";
import { requestPortalLinkFn } from "@/lib/portal-actions";
import { attestationText, type PriceContact } from "@/lib/price-contact";
import { buildSheetCsv, matchSheet, parseCsv, type SheetLine } from "@/lib/price-sheet";
import { pageHead } from "@/lib/seo";
import { FEES } from "@/lib/vendor-terms";
import { PUBLIC_PRICE_ASK } from "@/lib/vendor-vetting";

/**
 * One catalog's open price call (owner, 2026-12-02). A signed-out vendor signs
 * up or asks for a sign-in link that comes back here; a signed-in vendor enters
 * prices item by item, or downloads the catalog as a spreadsheet, fills it in,
 * and uploads it (read in the browser; the vendor checks the lines and saves).
 */
export const Route = createFileRoute("/buying/prices/$category")({
  loader: async ({ params }) => {
    const category = getSpendCategory(params.category);
    if (!category || !openCallCategories().some((row) => row.id === category.id)) throw notFound();
    const [read, controls] = await Promise.all([
      readOpenCallFn({ data: { categoryId: category.id } }),
      catalogControlsFn({ data: { categoryId: category.id } }),
    ]);
    return { categoryId: category.id, read, control: controlFor(controls, category.id) };
  },
  component: PriceCallPage,
  head: ({ loaderData }) => {
    const category = loaderData ? getSpendCategory(loaderData.categoryId) : undefined;
    return pageHead({
      title: category
        ? `Offer your prices: ${category.name} | United Under God`
        : "Offer your prices | United Under God",
      description: category
        ? `List your best prices for ${category.name.toLowerCase()} in the United Under God buying catalog for churches and Christian organizations.`
        : "List your best prices in the United Under God buying catalogs.",
      path: category ? openCallPath(category.id) : "/buying/prices",
    });
  },
});

function PriceCallPage() {
  const { categoryId, read, control } = Route.useLoaderData();
  const category = getSpendCategory(categoryId)!;
  return (
    <SiteShell>
      <section className="border-b border-rule bg-cream">
        <div className="mx-auto max-w-5xl px-5 py-14 md:px-8">
          <nav aria-label="Breadcrumb" className="text-sm text-muted">
            <Link to="/buying/prices" className="underline-offset-4 hover:text-ink hover:underline">
              Offer your prices
            </Link>
            {" / "}
            <span aria-current="page">{category.name}</span>
          </nav>
          <h1 className="mt-5 max-w-3xl text-4xl">Your prices for {category.name.toLowerCase()}</h1>
          <p className="mt-4 max-w-2xl text-muted">
            {control.suppliers.length
              ? "Every approved vendor’s prices are listed side by side in the states that have no program supplier."
              : "Every approved vendor’s prices are listed side by side, so there is no single winner."}{" "}
            Your competitors are invited too: give your best price. Price what you carry and leave
            the rest blank.
          </p>
          {control.suppliers.map((supplier) => (
            <p key={supplier.id} className="mt-4 max-w-2xl rounded-xl bg-paper p-4 text-sm text-ink shadow-[var(--shadow-border)]">
              <span className="font-medium">Program supplier.</span> In {describeStates(supplier.states, 8)},{" "}
              {supplier.company} is the one vendor churches see for this catalog. Prices from other
              vendors are listed for every other state.
            </p>
          ))}
          {control.enrollment === "closed" ? (
            <p className="mt-4 max-w-2xl rounded-xl bg-paper p-4 text-sm text-ink shadow-[var(--shadow-border)]" data-enrollment="closed">
              {closedMessage(categoryId, control.note)} Vendors already in it can sign in and update
              their prices.
            </p>
          ) : null}
          {category.subcategories
            .filter((sub) => sub.requires && sub.requires.kind !== "licensed")
            .map((sub) => (
              <p key={sub.id} className="mt-4 max-w-2xl rounded-xl bg-paper p-4 text-sm text-ink shadow-[var(--shadow-border)]">
                <span className="font-medium">{sub.name}.</span> {sub.requires!.note}
              </p>
            ))}
          <FeeDisclosure className="mt-4" />
        </div>
      </section>
      <section className="mx-auto max-w-5xl px-5 py-12 md:px-8">
        {read.state === "unavailable" ? (
          <p className="text-muted">This page could not load just now. Please try again shortly.</p>
        ) : read.state === "signed_out" ? (
          <SignedOut categoryId={categoryId} control={control} />
        ) : read.view.closed ? (
          <p className="max-w-2xl text-muted" role="status">
            {read.view.closed} The catalogs that are open are on{" "}
            <Link to="/buying/prices" className="text-forest underline-offset-4 hover:underline">
              the price calls page
            </Link>
            .
          </p>
        ) : (
          <PriceForm initial={read.view} />
        )}
      </section>
    </SiteShell>
  );
}

function SignedOut({ categoryId, control }: { categoryId: string; control: CatalogControl }) {
  const next = openCallPath(categoryId);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNote("");
    try {
      const out = await requestPortalLinkFn({ data: { email, next } });
      setNote(
        out.ok
          ? "If that email is on our vendor list, a sign-in link is on its way. Open it on this device to come back here."
          : out.error,
      );
    } catch {
      setNote("That did not go through. Please try again shortly.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="rounded-xl bg-cream p-6 shadow-[var(--shadow-border)]">
        <h2 className="font-display text-2xl">New to the program</h2>
        {control.enrollment === "closed" ? (
          <p className="mt-3 text-sm text-muted">
            This catalog is not taking new vendors right now.{control.note ? ` ${control.note}` : ""}{" "}
            Other catalogs may be:{" "}
            <Link to="/buying/prices" className="text-forest underline-offset-4 hover:underline">
              see which are open
            </Link>
            .
          </p>
        ) : (
          <>
            <p className="mt-3 text-sm text-muted">
              Sign up once: your company, what you supply, where you serve, and a few words about who
              you are. Then we email you a link to come back and enter your prices.
            </p>
            <Button asChild className="mt-5">
              <Link to="/buying/vendors" search={{ category: categoryId, next }}>
                Sign up as a vendor
              </Link>
            </Button>
          </>
        )}
      </div>
      <form className="rounded-xl bg-cream p-6 shadow-[var(--shadow-border)]" onSubmit={(event) => void onSubmit(event)}>
        <h2 className="font-display text-2xl">Already signed up</h2>
        <p className="mt-3 text-sm text-muted">We email you a sign-in link. No password.</p>
        <div className="mt-4 grid gap-1.5">
          <Label htmlFor="price-call-email">The email you signed up with</Label>
          <Input
            id="price-call-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        {note ? (
          <p className="mt-3 text-sm text-ink" role="status">
            {note}
          </p>
        ) : null}
        <Button type="submit" className="mt-4" disabled={busy}>
          {busy ? "Sending…" : "Email me a sign-in link"}
        </Button>
      </form>
    </div>
  );
}

type Added = SheetLine & { key: string; name: string };

const EMPTY: SheetLine = { product: "", sku: "", unitPrice: "", unit: "", minOrder: "", notes: "" };

function PriceForm({ initial }: { initial: OpenCallView }) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [lines, setLines] = useState<Map<string, SheetLine>>(
    () => new Map((initial.quote?.lines ?? []).map((line) => [line.itemId, line])),
  );
  const [added, setAdded] = useState<Added[]>([]);
  const [contact, setContact] = useState<PriceContact>(initial.quote?.priceContact ?? initial.defaultContact);
  const [attested, setAttested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [sheetNote, setSheetNote] = useState("");

  const listItems = useMemo(() => view.items.filter((item) => !item.added), [view.items]);
  const ownItems = useMemo(() => view.items.filter((item) => item.added), [view.items]);
  const groups = useMemo(() => {
    const out = new Map<string, typeof listItems>();
    for (const item of listItems) out.set(item.subcategory, [...(out.get(item.subcategory) ?? []), item]);
    return [...out.entries()];
  }, [listItems]);
  const pricedCount = [...lines.values()].filter((line) => line.unitPrice.trim()).length;

  function setLine(itemId: string, field: keyof SheetLine, value: string) {
    setLines((map) => new Map(map).set(itemId, { ...(map.get(itemId) ?? EMPTY), [field]: value }));
  }

  function download() {
    const csv = buildSheetCsv(
      view.items.map((item) => ({ id: item.id, name: item.name, unit: item.unit })),
      lines,
    );
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `uug-prices-${view.categoryId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setSheetNote("");
    try {
      let rows: unknown[][];
      if (/\.xlsx$/i.test(file.name)) {
        const { readSheet } = await import("read-excel-file/browser");
        rows = (await readSheet(file)) as unknown[][];
      } else if (/\.(csv|txt)$/i.test(file.name)) {
        rows = parseCsv(await file.text());
      } else {
        setSheetNote("Upload a .csv or .xlsx file. A PDF price list goes in your vendor portal instead.");
        return;
      }
      const match = matchSheet(rows, view.items.map((item) => ({ id: item.id, name: item.name, unit: item.unit })));
      if (match.unreadable) {
        setSheetNote("We could not find a price column. Download our spreadsheet above and fill in “Your price”.");
        return;
      }
      setLines((map) => {
        const next = new Map(map);
        // A sheet carries no public price: keep the one already typed for that item.
        for (const [id, line] of match.lines) next.set(id, { ...next.get(id), ...line });
        return next;
      });
      setAdded((rows) => [
        ...rows,
        ...match.added.map((row) => ({ ...row, key: crypto.randomUUID() })),
      ]);
      setSheetNote(
        `Filled ${match.lines.size} ${match.lines.size === 1 ? "item" : "items"} from ${file.name}` +
          (match.added.length ? `, and added ${match.added.length} of your own below` : "") +
          (match.skipped ? `. ${match.skipped} ${match.skipped === 1 ? "row was" : "rows were"} skipped (no item or no price)` : "") +
          ". Check them, then save.",
      );
    } catch {
      setSheetNote("That file could not be read. Try saving it as .csv and uploading again.");
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNote("");
    try {
      const out = await submitOpenCallFn({
        data: {
          categoryId: view.categoryId,
          lines: view.items.map((item) => ({ itemId: item.id, ...(lines.get(item.id) ?? EMPTY) })),
          added: added.filter((row) => row.name.trim()).map(({ key: _key, ...row }) => row),
          priceContact: contact,
          attested,
        },
      });
      if (!out.ok) {
        setNote(out.error);
        return;
      }
      setView(out.view);
      setLines(new Map((out.view.quote?.lines ?? []).map((line) => [line.itemId, line])));
      setAdded([]);
      setAttested(false);
      setNote(
        out.result.waiting
          ? `Saved ${out.result.priced} ${out.result.priced === 1 ? "price" : "prices"}. They are listed once we have reviewed your company; we will email you.`
          : `Saved. ${out.result.published} ${out.result.published === 1 ? "price is" : "prices are"} listed in the catalog now.`,
      );
      await router.invalidate();
    } catch {
      setNote("Your prices did not save. Please try again shortly.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-10" onSubmit={(event) => void onSubmit(event)}>
      <div className="rounded-xl bg-paper p-5 text-sm shadow-[var(--shadow-border)]">
        <p className="font-medium text-ink">{view.company}</p>
        <p className="mt-1 text-muted">
          {view.live
            ? "Your company is approved: saved prices are listed right away."
            : "Your company is waiting for review. Save your prices now; they are listed once you are approved."}{" "}
          Update your story and where you serve in your{" "}
          <Link to="/buying/portal" search={{ t: "" }} className="text-forest underline-offset-4 hover:underline">
            vendor portal
          </Link>
          .
        </p>
        <p className="mt-2 text-muted">
          {PUBLIC_PRICE_ASK}
        </p>
      </div>

      <div className="grid gap-3 rounded-xl bg-cream p-5 shadow-[var(--shadow-border)]">
        <h2 className="font-display text-xl">Prefer a spreadsheet?</h2>
        <p className="text-sm text-muted">
          Download this catalog, fill in your prices in Excel or Google Sheets, and upload it here
          (.xlsx or .csv). Your own price sheet works too if it has a price column. Churches find
          and compare only the prices entered here. A PDF price list can go in your{" "}
          <Link to="/buying/portal" search={{ t: "" }} hash="files" className="text-forest underline-offset-4 hover:underline">
            vendor portal
          </Link>{" "}
          as a reference on your page, but it is not searched and its prices are not listed.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="secondary" onClick={download}>
            Download the spreadsheet
          </Button>
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-md px-4 text-sm font-medium text-forest underline-offset-4 shadow-[var(--shadow-border)] hover:underline">
            Upload a filled spreadsheet
            <input type="file" accept=".xlsx,.csv,text/csv" className="sr-only" onChange={(event) => void upload(event)} />
          </label>
        </div>
        {sheetNote ? (
          <p className="text-sm text-ink" role="status">
            {sheetNote}
          </p>
        ) : null}
      </div>

      {groups.map(([group, items]) => (
        <fieldset key={group} className="grid gap-3">
          <legend className="mb-2 font-display text-xl">{group}</legend>
          {items.map((item) => (
            <ItemRow key={item.id} item={item} line={lines.get(item.id) ?? EMPTY} onChange={setLine} />
          ))}
        </fieldset>
      ))}

      <fieldset className="grid gap-3">
        <legend className="mb-2 font-display text-xl">Something this list doesn’t have</legend>
        <p className="text-sm text-muted">
          Add the things you sell that churches and ministries buy. Only you see these here; buyers
          see them in the catalog once listed.
        </p>
        {ownItems.map((item) => (
          <ItemRow key={item.id} item={item} line={lines.get(item.id) ?? EMPTY} onChange={setLine} />
        ))}
        {added.map((row) => (
          <AddedRow
            key={row.key}
            row={row}
            onChange={(next) => setAdded((rows) => rows.map((r) => (r.key === row.key ? next : r)))}
            onRemove={() => setAdded((rows) => rows.filter((r) => r.key !== row.key))}
          />
        ))}
        <div>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setAdded((rows) => [...rows, { ...EMPTY, name: "", key: crypto.randomUUID() }])}
          >
            Add an item
          </Button>
        </div>
      </fieldset>

      <fieldset className="grid gap-4 rounded-xl bg-cream p-5 shadow-[var(--shadow-border)]">
        <legend className="sr-only">Who stands behind these prices</legend>
        <h2 className="font-display text-xl">Who stands behind these prices</h2>
        <p className="text-sm text-muted">
          A senior person at your company who can commit it to these prices for their term. A listed
          price can go down any time but not up until its term ends.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {(["name", "title", "email", "phone"] as const).map((field) => (
            <div key={field} className="grid gap-1.5">
              <Label htmlFor={`price-contact-${field}`}>{field[0]!.toUpperCase() + field.slice(1)}</Label>
              <Input
                id={`price-contact-${field}`}
                type={field === "email" ? "email" : field === "phone" ? "tel" : "text"}
                required
                value={contact[field]}
                onChange={(event) => setContact((c) => ({ ...c, [field]: event.target.value }))}
              />
            </div>
          ))}
        </div>
        <label className="flex min-h-11 items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1 size-4 accent-[var(--color-forest)]"
            checked={attested}
            onChange={(event) => setAttested(event.target.checked)}
          />
          {attestationText(view.company)}
        </label>
        <p className="text-sm text-muted">
          United Under God receives {FEES.rebate.percent}% of what buyers pay you through the
          program, under the{" "}
          <Link to="/buying/vendor-terms" className="text-forest underline-offset-4 hover:underline">
            Vendor Terms
          </Link>
          .
        </p>
      </fieldset>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : pricedCount ? `Save ${pricedCount} ${pricedCount === 1 ? "price" : "prices"}` : "Save prices"}
        </Button>
        {note ? (
          <p className="text-sm text-ink" role="status">
            {note}
          </p>
        ) : null}
      </div>
    </form>
  );
}

function ItemRow({
  item,
  line,
  onChange,
}: {
  item: OpenCallView["items"][number];
  line: SheetLine;
  onChange: (itemId: string, field: keyof SheetLine, value: string) => void;
}) {
  const id = `item-${item.id}`;
  return (
    <div className="grid gap-3 rounded-xl bg-paper p-4 shadow-[var(--shadow-border)] md:grid-cols-[1.4fr_1fr_0.6fr_0.6fr]">
      <div>
        <p className="font-medium">{item.name}</p>
        <p className="text-xs text-muted">
          We list it by the {item.unit || "unit"}
          {item.specs.length ? ` · say: ${item.specs.join(", ")}` : ""}
        </p>
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`${id}-product`} className="text-xs">
          Your product (brand, model)
        </Label>
        <Input id={`${id}-product`} value={line.product} onChange={(e) => onChange(item.id, "product", e.target.value)} />
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`${id}-price`} className="text-xs">
          Price (USD)
        </Label>
        <Input
          id={`${id}-price`}
          inputMode="decimal"
          placeholder="0.00"
          value={line.unitPrice}
          onChange={(e) => onChange(item.id, "unitPrice", e.target.value)}
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`${id}-public`} className="text-xs">
          Your public price
        </Label>
        <Input
          id={`${id}-public`}
          inputMode="decimal"
          placeholder="0.00"
          value={line.publicPrice ?? ""}
          onChange={(e) => onChange(item.id, "publicPrice", e.target.value)}
        />
      </div>
      <details className="md:col-span-4">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm text-forest">
          Where your public price is posted, unit, item number, minimum, notes
        </summary>
        <div className="grid gap-3 pb-1 sm:grid-cols-2">
          {(
            [
              ["publicSource", "Where your public price is posted (link)"],
              ["unit", `Your unit (if not per ${item.unit || "unit"})`],
              ["sku", "Your item #"],
              ["minOrder", "Minimum order"],
              ["notes", "Notes for buyers"],
            ] as const
          ).map(([field, label]) => (
            <div key={field} className="grid gap-1">
              <Label htmlFor={`${id}-${field}`} className="text-xs">
                {label}
              </Label>
              <Input id={`${id}-${field}`} value={line[field] ?? ""} onChange={(e) => onChange(item.id, field, e.target.value)} />
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

function AddedRow({ row, onChange, onRemove }: { row: Added; onChange: (row: Added) => void; onRemove: () => void }) {
  const id = `added-${row.key}`;
  const field = (name: keyof Added, label: string, props: Record<string, string> = {}) => (
    <div className="grid gap-1">
      <Label htmlFor={`${id}-${name}`} className="text-xs">
        {label}
      </Label>
      <Input id={`${id}-${name}`} value={row[name] ?? ""} onChange={(e) => onChange({ ...row, [name]: e.target.value })} {...props} />
    </div>
  );
  return (
    <div className="grid gap-3 rounded-xl bg-paper p-4 shadow-[var(--shadow-border)] sm:grid-cols-2 md:grid-cols-3">
      {field("name", "Item")}
      {field("product", "Your product (brand, model)")}
      {field("unitPrice", "Price (USD)", { inputMode: "decimal", placeholder: "0.00" })}
      {field("publicPrice", "Your public price", { inputMode: "decimal", placeholder: "0.00" })}
      {field("publicSource", "Where it is posted (link)")}
      {field("unit", "Unit")}
      {field("sku", "Your item #")}
      {field("notes", "Notes for buyers")}
      <div>
        <Button type="button" variant="ghost" onClick={onRemove}>
          Remove
        </Button>
      </div>
    </div>
  );
}
