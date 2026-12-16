import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { BecomeMemberCta, MemberLockedLine } from "@/components/member-gate";
import { CovenantBadge } from "@/components/report-problem";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import { ORG_KINDS } from "@/lib/church-needs";
import {
  howOftenLabel,
  money,
  sharingPromise,
  summarySentence,
  type CheckedLine,
  type PriceCheckView,
} from "@/lib/price-check";
import { readPriceCheckFn, requestQuotesFn } from "@/lib/price-check-actions";
import { longDate } from "@/lib/price-term";
import { pageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";

/** A person's private price check. Opens only from the link we showed and emailed them. */
export const Route = createFileRoute("/buying/price-check/$token")({
  loader: ({ params }) => readPriceCheckFn({ data: { token: params.token } }),
  component: PriceCheckResultPage,
  head: () => {
    const head = pageHead({
      title: "Your price check | United Under God",
      path: "/buying/price-check",
      noindex: true,
    });
    // The path carries the private token; do not leak it in a Referer.
    return { ...head, meta: [...head.meta, { name: "referrer", content: "no-referrer" }] };
  },
});

type OpenView = Extract<PriceCheckView, { state: "open" }>;

function PriceCheckResultPage() {
  const loaded = Route.useLoaderData();
  const { token } = Route.useParams();
  return (
    <SiteShell>
      <section className="mx-auto max-w-4xl px-5 py-16 md:px-8">
        <p className="text-xs font-semibold tracking-[0.18em] text-forest uppercase">
          Your price check
        </p>
        {loaded.state === "unavailable" ? (
          <p className="mt-4 text-muted">
            This page could not be loaded just now. Please try again shortly.
          </p>
        ) : loaded.state === "denied" ? (
          <>
            <h1 className="mt-3 text-3xl">This link is not valid</h1>
            <p className="mt-4 max-w-2xl text-muted">
              This page opens only from the private link in our email. Check that the whole link was
              copied, or reply to the email and we will send it again.
            </p>
            <p className="mt-4">
              <Link
                to="/buying/price-check"
                className="text-forest underline-offset-4 hover:underline"
              >
                Start a new price check
              </Link>
            </p>
          </>
        ) : (
          <Results initial={loaded} token={token} />
        )}
        <p className="mt-12 border-t border-rule pt-6 text-sm text-muted">
          Keep this link to yourself. Questions? Reply to our email, or write to{" "}
          <a
            href="mailto:lincoln@unitedundergod.org"
            className="text-forest underline-offset-4 hover:underline"
          >
            lincoln@unitedundergod.org
          </a>
          .
        </p>
      </section>
    </SiteShell>
  );
}

function Results({ initial, token }: { initial: OpenView; token: string }) {
  const [view, setView] = useState<OpenView>(initial);
  const noun = ORG_KINDS[view.orgKind].noun;
  const { summary } = view;
  return (
    <>
      <h1 className="mt-3 text-3xl md:text-4xl">{summarySentence(summary)}</h1>
      <p className="mt-4 max-w-2xl text-muted">
        {view.orgName}, {view.place}. Compared with today’s program prices. This page updates as new
        program prices come in, so check back.
      </p>
      <dl className="mt-8 grid gap-4 sm:grid-cols-2">
        <Stat label="Could pay less" value={String(summary.over)} />
        <Stat label="Already a good price" value={String(summary.good)} />
        <Stat label="No program price yet" value={String(summary.open)} />
        <Stat
          label="Yearly savings we could total"
          value={summary.perYear > 0 ? money(summary.perYear) : "—"}
        />
      </dl>

      {summary.over > 0 && !view.canOrder ? (
        <BecomeMemberCta what="how to order at the lower prices" className="mt-10" />
      ) : null}

      <ul className="mt-10 grid gap-5">
        {view.lines.map((line) => (
          <li key={line.id}>
            <LineCard line={line} token={token} canOrder={view.canOrder} onView={setView} />
          </li>
        ))}
      </ul>

      <div className="mt-10 rounded-xl bg-cream p-6 shadow-[var(--shadow-border)]">
        <h2 className="font-display text-xl">Thank you for helping other churches</h2>
        <ul className="mt-3 grid list-disc gap-2 pl-5 text-sm text-muted">
          {sharingPromise(noun).map((sentence) => (
            <li key={sentence}>{sentence}</li>
          ))}
        </ul>
        <p className="mt-4 text-sm">
          <Link to="/buying/price-check" className="text-forest underline-offset-4 hover:underline">
            Check more prices
          </Link>
          {" · "}
          <Link to="/buying" className="text-forest underline-offset-4 hover:underline">
            Browse the buying catalogs
          </Link>
        </p>
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-paper p-5 shadow-[var(--shadow-border)]">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 font-display text-2xl">{value}</dd>
    </div>
  );
}

const TONE: Record<CheckedLine["result"]["verdict"], string> = {
  over: "You could pay less",
  good: "You already have a good price",
  none: "No program price yet",
  need_model: "Add the model to compare",
};

function LineCard({
  line,
  token,
  canOrder,
  onView,
}: {
  line: CheckedLine;
  token: string;
  canOrder: boolean;
  onView: (view: OpenView) => void;
}) {
  const { result } = line;
  const often = howOftenLabel(line.frequency).toLowerCase();
  const program = result.program;
  return (
    <article
      className={cn(
        "rounded-xl p-5 shadow-[var(--shadow-border)] sm:p-6",
        result.verdict === "over" ? "bg-cream" : "bg-paper",
      )}
      data-verdict={result.verdict}
    >
      <p className="text-xs font-semibold tracking-[0.14em] text-forest uppercase">
        {TONE[result.verdict]}
      </p>
      <h2 className="mt-2 font-display text-xl">{line.description}</h2>
      <p className="mt-1 text-sm text-muted">
        You pay {money(line.unitPrice)} per {line.unit}
        {line.supplier ? ` to ${line.supplier}` : ""}
        {line.quantity ? `, ${line.quantity} at a time` : ""}
        {often ? `, ${often}` : ""}.
      </p>

      {result.verdict === "over" && program ? (
        <div className="mt-4 grid gap-2 text-sm">
          <p className="text-base">
            <span className="font-medium text-forest">
              {money(program.unitPrice)} per {program.unit}
            </span>{" "}
            from {program.vendorName}
            {program.covenant ? <CovenantBadge className="ml-1" /> : null}
          </p>
          <p className="text-muted">
            Program item: {program.title}. Check that it matches what you buy.
          </p>
          <p>
            That is {money(result.savingsPerUnit)} less per {line.unit} ({result.savingsPercent}%)
            {result.savingsPerYear !== null ? `, about ${money(result.savingsPerYear)} a year` : ""}
            .
          </p>
          {program.goodThrough ? (
            <p className="text-muted">Good through {longDate(program.goodThrough)}.</p>
          ) : null}
          {canOrder ? (
            <HowToOrder program={program} />
          ) : (
            <MemberLockedLine what="how to order at this price" />
          )}
        </div>
      ) : null}

      {result.verdict === "good" ? (
        <p className="mt-4 text-sm text-muted">
          {program
            ? `That matches or beats every program price we have (the lowest is ${money(program.unitPrice)} per ${program.unit}). `
            : ""}
          Thank you for sharing it. We may ask {line.supplier || "your supplier"} to offer this
          price to other churches. We will not name you.
        </p>
      ) : null}

      {result.verdict === "none" || result.verdict === "need_model" ? (
        <AskForQuotes line={line} token={token} onView={onView} />
      ) : null}
    </article>
  );
}

function HowToOrder({ program }: { program: NonNullable<CheckedLine["result"]["program"]> }) {
  const contact = program.priceContact;
  return (
    <div className="mt-2 rounded-lg bg-paper p-4 shadow-[var(--shadow-border)]">
      <p className="font-medium">How to get this price</p>
      {program.referenceCode ? (
        <p className="mt-1 text-muted">
          Give {program.vendorName} the program reference{" "}
          <span className="font-mono text-ink">{program.referenceCode}</span>.
        </p>
      ) : null}
      {contact.name || contact.email || contact.phone ? (
        <p className="mt-1 text-muted">
          {[contact.name, contact.title].filter(Boolean).join(", ")}
          {contact.phone ? ` · ${contact.phone}` : ""}
          {contact.email ? (
            <>
              {" · "}
              <a
                href={`mailto:${contact.email}`}
                className="text-forest underline-offset-4 hover:underline"
              >
                {contact.email}
              </a>
            </>
          ) : null}
        </p>
      ) : null}
      <p className="mt-1 text-muted">You buy from them and pay them directly.</p>
    </div>
  );
}

function AskForQuotes({
  line,
  token,
  onView,
}: {
  line: CheckedLine;
  token: string;
  onView: (view: OpenView) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (line.needId) {
    return (
      <p className="mt-4 text-sm text-muted">
        We are asking suppliers to quote on this. We emailed you a private link where you will see
        the quotes.
      </p>
    );
  }
  async function ask() {
    setBusy(true);
    setError("");
    try {
      const out = await requestQuotesFn({ data: { token, lineId: line.id } });
      if (!out.ok) {
        setError(out.error);
        return;
      }
      if (out.view.state === "open") onView(out.view);
    } catch {
      setError("That did not save. Please try again shortly.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-4 grid gap-3 text-sm">
      <p className="text-muted">
        {line.result.verdict === "need_model"
          ? "Prices depend on the exact model. Ask us to get it quoted and tell us the model when we write."
          : "We do not have a program price for this yet. We can ask suppliers to quote on it. They never see your name, and you choose a quote or none."}
      </p>
      <div>
        <Button type="button" variant="secondary" disabled={busy} onClick={() => void ask()}>
          {busy ? "Asking…" : "Get quotes on this"}
        </Button>
      </div>
      {error ? (
        <p className="text-ink" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
