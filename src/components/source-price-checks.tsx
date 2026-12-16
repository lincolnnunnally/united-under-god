import { useEffect, useState } from "react";
import { ORG_KINDS } from "@/lib/church-needs";
import { howOftenLabel, money, summarySentence } from "@/lib/price-check";
import { readPriceChecksDeskFn, type PriceChecksDeskView } from "@/lib/price-check-actions";

const VERDICT_LABELS = {
  over: "Paying more than a program price",
  good: "Good price",
  none: "No program price yet",
  need_model: "No model given",
} as const;

/**
 * Price checks sent on /buying/price-check, read-only. Supplier leads first:
 * a supplier someone named on a good or unpriced line, who may be asked to
 * offer that price to other churches. Never tell a supplier which church
 * named it or what that church pays. Staff only.
 */
export function PriceChecksSection({ bids }: { bids: unknown }) {
  const [desk, setDesk] = useState<PriceChecksDeskView | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    readPriceChecksDeskFn()
      .then(setDesk)
      .catch((err) => setError(err instanceof Error ? err.message : "Price checks did not load."));
  }, [bids]);

  return (
    <section className="mt-12 border-t border-rule pt-8" aria-labelledby="price-checks-title">
      <h2 id="price-checks-title" className="font-display text-2xl">
        Price checks
      </h2>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        What churches told us they pay, compared with the buying book today. A line with no program
        price can become a need from the church’s own page. A named supplier with a good price is a
        lead: ask them to offer it to other churches, without naming who told us.
      </p>
      {error ? (
        <p className="mt-4 text-sm text-ink" role="alert">
          {error}
        </p>
      ) : null}
      {!desk ? (
        error ? null : (
          <p className="mt-4 text-sm text-muted">Loading price checks…</p>
        )
      ) : !desk.ready ? (
        <p className="mt-4 text-sm text-muted">
          Price checks start once migrations/0020_price_checks.sql is applied.
        </p>
      ) : desk.checks.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No price checks yet.</p>
      ) : (
        <>
          <h3 className="mt-6 font-display text-lg">Supplier leads ({desk.leads.length})</h3>
          {desk.leads.length === 0 ? (
            <p className="mt-2 text-sm text-muted">None yet.</p>
          ) : (
            <ul className="mt-2 grid gap-2 text-sm">
              {desk.leads.map((lead, index) => (
                <li
                  key={`${lead.checkId}-${index}`}
                  className="rounded-lg bg-paper p-3 shadow-[var(--shadow-border)]"
                >
                  <span className="font-medium">{lead.supplier}</span> ({lead.state}): {lead.item},{" "}
                  {lead.description}, {money(lead.unitPrice)} per {lead.unit}.{" "}
                  <span className="text-muted">{VERDICT_LABELS[lead.verdict]}.</span>
                </li>
              ))}
            </ul>
          )}

          <h3 className="mt-8 font-display text-lg">Checks ({desk.checks.length})</h3>
          <ul className="mt-2 grid gap-4">
            {desk.checks.map((check) => (
              <li
                key={check.id}
                className="rounded-xl bg-paper p-4 shadow-[var(--shadow-border)] sm:p-5"
              >
                <p className="font-medium">
                  {check.orgName}{" "}
                  <span className="text-sm font-normal text-muted">
                    ({ORG_KINDS[check.orgKind].label}, {check.place}) ·{" "}
                    {new Date(check.createdAt).toLocaleDateString()}
                  </span>
                </p>
                <p className="text-sm text-muted">
                  {check.contactName} ·{" "}
                  <a href={`mailto:${check.email}`} className="text-forest hover:underline">
                    {check.email}
                  </a>
                  {check.phone ? ` · ${check.phone}` : ""}
                </p>
                <p className="mt-2 text-sm">{summarySentence(check.summary)}</p>
                <ul className="mt-2 grid gap-1 text-sm text-muted">
                  {check.lines.map((line) => (
                    <li key={line.id}>
                      <span className="text-ink">{VERDICT_LABELS[line.result.verdict]}:</span>{" "}
                      {line.itemName} — {line.description}, {money(line.unitPrice)} per {line.unit}
                      {line.supplier ? ` from ${line.supplier}` : ""}
                      {line.quantity ? `, ${line.quantity} at a time` : ""}
                      {line.frequency ? `, ${howOftenLabel(line.frequency).toLowerCase()}` : ""}
                      {line.result.program
                        ? ` (lowest program: ${money(line.result.program.unitPrice)}, ${line.result.program.vendorName})`
                        : ""}
                      {line.needId ? " · quotes asked for" : ""}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
