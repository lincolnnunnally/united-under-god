import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { InquiryDone } from "@/components/inquiry-done";
import { SiteShell } from "@/components/site-shell";
import { uugLead } from "@/components/uug-telemetry";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ORG_KINDS } from "@/lib/church-needs";
import { INQUIRY_UNREACHABLE } from "@/lib/desk";
import {
  HOW_OFTEN,
  MAX_CHECK_LINES,
  agreementText,
  checkCategories,
  checkItem,
  sharingPromise,
  type PriceCheckLineInput,
} from "@/lib/price-check";
import { submitPriceCheckFn } from "@/lib/price-check-actions";
import { pageHead, serviceJsonLd } from "@/lib/seo";

export const Route = createFileRoute("/buying/price-check/")({
  component: PriceCheckPage,
  head: () =>
    pageHead({
      title: "Free price check: are you paying too much? | United Under God",
      description:
        "Tell us what your church, ministry, or Christian-owned business pays for paper, toner, copier leases, supplies, and services. See line by line where you could pay less, and how. Free.",
      path: "/buying/price-check",
      jsonLd: [
        serviceJsonLd({
          name: "Free price check",
          description:
            "Compare what a church, ministry, or Christian-owned business pays with group program prices, line by line, with the way to get each lower price.",
          path: "/buying/price-check",
          audience: "Churches, charities, and Christian-owned businesses",
        }),
      ],
    }),
});

const SELECT_CLASS =
  "min-h-11 w-full rounded-md bg-paper px-3.5 text-base text-ink shadow-[var(--shadow-border)] outline-none focus-visible:shadow-[0_0_0_2px_var(--color-forest)] disabled:opacity-50 md:text-sm";

const CATEGORIES = checkCategories();

const STEPS = [
  {
    title: "Tell us what you buy",
    body: "Paper, toner, a copier lease, cleaning supplies, trash pickup. What you pay, and who you buy from if you like.",
  },
  {
    title: "See it line by line",
    body: "Right away, each line shows whether a program price is lower, by how much, and over a year when we can work it out.",
  },
  {
    title: "Get the better price",
    body: "Where a program price is lower, we show who offers it and how to order. Where there is none yet, one click asks suppliers to quote.",
  },
  {
    title: "Help other churches",
    body: "A good price you already have can become a good price for other churches too. Your name and what you pay stay private.",
  },
];

function PriceCheckPage() {
  return (
    <SiteShell>
      <section className="border-b border-rule bg-cream">
        <div className="mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-20">
          <nav aria-label="Breadcrumb" className="text-sm text-muted">
            <Link to="/buying" className="underline-offset-4 hover:text-ink hover:underline">
              Group buying
            </Link>
            {" / "}
            <span aria-current="page">Price check</span>
          </nav>
          <p className="mt-6 text-xs font-semibold tracking-[0.18em] text-forest uppercase">
            Free for churches, ministries, and Christian-owned businesses
          </p>
          <h1 className="mt-3 max-w-3xl text-4xl">Are you paying too much?</h1>
          <p className="mt-5 max-w-2xl text-muted">
            Most churches buy the same things from the same place for years and never find out what
            others pay. Take ten minutes with your last few bills. We’ll show you, line by line,
            where you could pay less and how.
          </p>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {STEPS.map((step) => (
              <div
                key={step.title}
                className="rounded-xl bg-paper p-5 shadow-[var(--shadow-border)]"
              >
                <h2 className="font-display text-lg">{step.title}</h2>
                <p className="mt-2 text-sm text-muted">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-4xl px-5 py-12 md:px-8">
        <PriceCheckForm />
      </section>
    </SiteShell>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

type Row = Required<PriceCheckLineInput> & { key: string };

/** Keys are counters, not random, so the server render and the browser agree on field ids. */
function emptyRow(n: number): Row {
  return {
    key: `line${n}`,
    catalogItem: "",
    description: "",
    supplier: "",
    unitPrice: "",
    unit: "",
    quantity: "",
    frequency: "",
  };
}

function PriceCheckForm() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[]>(() => [emptyRow(0), emptyRow(1), emptyRow(2)]);
  const nextKey = useRef(3);
  const [kind, setKind] = useState<keyof typeof ORG_KINDS>("church");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const noun = ORG_KINDS[kind].noun;

  function update(key: string, field: keyof PriceCheckLineInput, value: string) {
    setRows((all) => all.map((row) => (row.key === key ? { ...row, [field]: value } : row)));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    setBusy(true);
    try {
      const result = await submitPriceCheckFn({
        data: {
          orgKind: kind,
          orgName: value("org"),
          contactName: value("contactName"),
          email: value("email"),
          phone: value("phone"),
          city: value("city"),
          state: value("state"),
          zip: value("zip"),
          agreed,
          lines: rows.map(({ key: _key, ...row }) => row),
          hp: value("fax"),
        },
      });
      if (!result.ok) {
        setError(result.error || INQUIRY_UNREACHABLE);
        return;
      }
      // A filled honeypot is answered "saved" but nothing is saved; it is not a lead.
      if (result.saved && !value("fax")) uugLead("price-check");
      if (result.token) {
        await navigate({ to: "/buying/price-check/$token", params: { token: result.token } });
        return;
      }
      setUnsaved(!result.saved);
      if (result.saved) setError("Thank you. We have your price check and will email you.");
    } catch {
      setError(INQUIRY_UNREACHABLE);
    } finally {
      setBusy(false);
    }
  }

  if (unsaved) return <InquiryDone saved={false} emailed />;

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      className="relative grid gap-8 rounded-xl bg-cream p-5 shadow-[var(--shadow-border)] sm:p-7"
    >
      <div className="absolute -left-[9999px]" aria-hidden="true">
        <label htmlFor="check-fax">Fax</label>
        <input id="check-fax" name="fax" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="rounded-xl bg-paper p-5 shadow-[var(--shadow-border)]">
        <h2 className="font-display text-xl">What you share helps other churches</h2>
        <ul className="mt-3 grid list-disc gap-2 pl-5 text-sm text-muted">
          {sharingPromise(noun).map((sentence) => (
            <li key={sentence}>{sentence}</li>
          ))}
        </ul>
      </div>

      <fieldset className="grid gap-5">
        <legend className="mb-2 font-display text-xl">What you buy and what you pay</legend>
        <p className="text-sm text-muted">
          One line for each thing. Have your last bill or invoice handy. For toner and copiers, give
          the model, since the price depends on it.
        </p>
        {rows.map((row, index) => (
          <LineFields
            key={row.key}
            row={row}
            number={index + 1}
            onChange={(field, value) => update(row.key, field, value)}
            onRemove={
              rows.length > 1
                ? () => setRows((all) => all.filter((r) => r.key !== row.key))
                : undefined
            }
          />
        ))}
        {rows.length < MAX_CHECK_LINES ? (
          <div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setRows((all) => [...all, emptyRow(nextKey.current++)])}
            >
              Add another line
            </Button>
          </div>
        ) : null}
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 font-display text-xl">Who it’s for</legend>
        <div className="grid gap-1.5 sm:col-span-2">
          <span className="text-sm font-medium" id="check-kind-label">
            We are a
          </span>
          <div
            role="radiogroup"
            aria-labelledby="check-kind-label"
            className="flex flex-wrap gap-2"
          >
            {(Object.keys(ORG_KINDS) as (keyof typeof ORG_KINDS)[]).map((key) => (
              <label
                key={key}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md bg-paper px-3.5 text-sm shadow-[var(--shadow-border)] has-[:checked]:shadow-[0_0_0_2px_var(--color-forest)]"
              >
                <input
                  type="radio"
                  name="orgKind"
                  value={key}
                  checked={kind === key}
                  onChange={() => setKind(key)}
                />
                {ORG_KINDS[key].label}
              </label>
            ))}
          </div>
        </div>
        <Field label={kind === "church" ? "Church name" : "Organization name"} htmlFor="check-org">
          <Input id="check-org" name="org" autoComplete="organization" required />
        </Field>
        <Field label="Your name" htmlFor="check-contact">
          <Input id="check-contact" name="contactName" autoComplete="name" required />
        </Field>
        <Field label="Email (we send your results here)" htmlFor="check-email">
          <Input id="check-email" name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Phone (optional)" htmlFor="check-phone">
          <Input id="check-phone" name="phone" type="tel" autoComplete="tel" />
        </Field>
        <Field label="City" htmlFor="check-city">
          <Input id="check-city" name="city" autoComplete="address-level2" required />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="State" htmlFor="check-state">
            <Input
              id="check-state"
              name="state"
              autoComplete="address-level1"
              placeholder="GA"
              maxLength={2}
              autoCapitalize="characters"
              required
            />
          </Field>
          <Field label="ZIP (optional)" htmlFor="check-zip">
            <Input
              id="check-zip"
              name="zip"
              autoComplete="postal-code"
              inputMode="numeric"
              maxLength={10}
            />
          </Field>
        </div>
      </fieldset>

      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="agreed"
          className="mt-1 size-4 shrink-0"
          checked={agreed}
          onChange={(event) => setAgreed(event.target.checked)}
          required
        />
        <span>{agreementText(noun)}</span>
      </label>

      {error ? (
        <p className="text-sm text-ink" role="alert">
          {error}
        </p>
      ) : null}
      <div>
        <Button type="submit" disabled={busy}>
          {busy ? "Checking…" : "Check my prices"}
        </Button>
      </div>
    </form>
  );
}

function LineFields({
  row,
  number,
  onChange,
  onRemove,
}: {
  row: Row;
  number: number;
  onChange: (field: keyof PriceCheckLineInput, value: string) => void;
  onRemove?: () => void;
}) {
  const item = row.catalogItem ? checkItem(row.catalogItem) : undefined;
  const id = (field: string) => `check-${row.key}-${field}`;
  const describe = item
    ? item.byModel
      ? "Make and model"
      : "Brand or details (optional)"
    : "What you buy";
  const placeholder = item?.byModel
    ? item.id === "toner-cartridge"
      ? "HP 58A black"
      : "Make and model"
    : item
      ? "Brand, size, or anything that matters"
      : "Folding tables, 6 ft";
  return (
    <div
      className="grid gap-4 rounded-xl bg-paper p-4 shadow-[var(--shadow-border)] sm:p-5"
      data-check-line=""
    >
      <div className="flex items-center justify-between gap-3">
        <p className="font-display text-lg">Line {number}</p>
        {onRemove ? (
          <button
            type="button"
            onClick={onRemove}
            className="text-sm text-muted underline-offset-4 hover:underline"
          >
            Remove
          </button>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="What is it?" htmlFor={id("item")}>
          <select
            id={id("item")}
            className={SELECT_CLASS}
            value={row.catalogItem}
            onChange={(event) => onChange("catalogItem", event.target.value)}
          >
            <option value="">Something else</option>
            {CATEGORIES.map((category) => (
              <optgroup key={category.id} label={category.name}>
                {category.items.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field label={describe} htmlFor={id("description")}>
          <Input
            id={id("description")}
            value={row.description}
            onChange={(event) => onChange("description", event.target.value)}
            placeholder={placeholder}
            maxLength={160}
          />
        </Field>
        <Field
          label={`What you pay per ${item ? item.unit : row.unit || "unit"}`}
          htmlFor={id("price")}
        >
          <Input
            id={id("price")}
            value={row.unitPrice}
            onChange={(event) => onChange("unitPrice", event.target.value)}
            inputMode="decimal"
            placeholder="$0.00"
            maxLength={20}
          />
        </Field>
        {item ? (
          <Field label="Who you buy from (optional)" htmlFor={id("supplier")}>
            <Input
              id={id("supplier")}
              value={row.supplier}
              onChange={(event) => onChange("supplier", event.target.value)}
              maxLength={120}
            />
          </Field>
        ) : (
          <Field label="Priced per (each, case, month…)" htmlFor={id("unit")}>
            <Input
              id={id("unit")}
              value={row.unit}
              onChange={(event) => onChange("unit", event.target.value)}
              placeholder="each"
              maxLength={40}
            />
          </Field>
        )}
        <Field label="How many each time (optional)" htmlFor={id("qty")}>
          <Input
            id={id("qty")}
            value={row.quantity}
            onChange={(event) => onChange("quantity", event.target.value)}
            inputMode="decimal"
            placeholder={item ? `2 (${item.unit})` : "2"}
            maxLength={20}
          />
        </Field>
        <Field label="How often (optional)" htmlFor={id("often")}>
          <select
            id={id("often")}
            className={SELECT_CLASS}
            value={row.frequency}
            onChange={(event) => onChange("frequency", event.target.value)}
          >
            <option value="">Choose</option>
            {HOW_OFTEN.map((often) => (
              <option key={often.id} value={often.id}>
                {often.label}
              </option>
            ))}
          </select>
        </Field>
        {item ? null : (
          <div className="sm:col-span-2">
            <Field label="Who you buy from (optional)" htmlFor={id("supplier")}>
              <Input
                id={id("supplier")}
                value={row.supplier}
                onChange={(event) => onChange("supplier", event.target.value)}
                maxLength={120}
              />
            </Field>
          </div>
        )}
      </div>
    </div>
  );
}
