import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  researchVendorFn,
  setVendorCheckFn,
  type DeskView,
  type VendorRow,
} from "@/lib/source-actions";
import {
  CHECKS,
  PRICE_BAR,
  STAFF_CHECKS,
  STAGE_LABELS,
  type CheckResult,
  type CheckState,
  type Vetting,
} from "@/lib/vendor-vetting";
import { cn } from "@/lib/utils";

type Run = (work: () => Promise<DeskView>) => Promise<boolean>;

const STATE_LABELS: Record<CheckState, string> = {
  met: "Met",
  missing: "Not yet",
  concern: "Concern",
  na: "Not applicable",
};

const SELECT_CLASS =
  "min-h-11 w-full rounded-md bg-paper px-3 text-sm text-ink shadow-[var(--shadow-border)] outline-none focus-visible:shadow-[0_0_0_2px_var(--color-forest)]";

function pct(value: number) {
  return `${Math.round(value * 100)}%`;
}

/** One line for the vendor card's header: stage and grade. */
export function VettingSummary({ vetting }: { vetting: Vetting | undefined }) {
  if (!vetting) return null;
  return (
    <p className="mt-1 text-sm" data-vetting-stage={vetting.stage}>
      <span className={cn("font-medium", vetting.stage === "vetted" ? "text-forest" : "text-ink")}>
        {STAGE_LABELS[vetting.stage]}
      </span>
      <span className="text-muted">
        {" "}
        · grade {vetting.score}/100{vetting.grade ? ` (${vetting.grade})` : ""}
      </span>
    </p>
  );
}

/** The desk's vetting checklist for one vendor: checks, prices, references, research. */
export function VettingPanel({ vendor, desk, onRun }: { vendor: VendorRow; desk: DeskView; onRun: Run }) {
  const vetting = desk.vetting[vendor.id];
  const research = desk.research[vendor.id];
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  if (!desk.vettingReady || !vetting) {
    return (
      <p className="mt-3 text-sm text-muted">
        Vetting starts once migrations/0023_vendor_vetting.sql is applied (the next deploy does it).
      </p>
    );
  }

  async function runResearch() {
    setBusy(true);
    setNote("");
    try {
      const ok = await onRun(() => researchVendorFn({ data: { vendorId: vendor.id } }));
      if (ok) setNote("Research saved below.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 grid gap-4 border-t border-rule pt-4" data-vetting="">
      <div>
        <p className="text-sm font-medium">Vetting</p>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Nothing here turns a vendor away. The vendor sees the same checklist in its portal, with what to do
          next. Churches see the Vetted mark only when every check is met.
          {vendor.status !== "approved" && vetting.stage !== "vetted"
            ? " Approving now lists this vendor without the Vetted mark."
            : ""}
        </p>
      </div>
      <ul className="grid gap-3">
        {vetting.checks.map((check) => (
          <CheckRow key={check.key} vendorId={vendor.id} check={check} onRun={onRun} />
        ))}
      </ul>
      <PriceTable vetting={vetting} />
      <div className="grid gap-1 text-sm">
        <p className="font-medium">References the vendor gave</p>
        <p className="whitespace-pre-wrap text-muted">{vetting.references || "None yet."}</p>
      </div>
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" disabled={busy} onClick={() => void runResearch()}>
            {busy ? "Researching… (up to a few minutes)" : "Research this vendor"}
          </Button>
          {note ? (
            <span className="text-sm text-ink" role="status">
              {note}
            </span>
          ) : null}
        </div>
        {!desk.aiReady ? (
          <p className="text-xs text-subtle">
            AI web research is not set up yet, so this checks the domain and website only.
          </p>
        ) : null}
        {research ? <ResearchView research={research} /> : null}
      </div>
    </div>
  );
}

function CheckRow({ vendorId, check, onRun }: { vendorId: string; check: CheckResult; onRun: Run }) {
  const def = CHECKS.find((row) => row.key === check.key)!;
  const editable = STAFF_CHECKS.includes(check.key);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<CheckState>(check.key === "pricing" && check.state !== "met" ? "met" : check.state);
  const [noteText, setNoteText] = useState(check.note);
  const [url, setUrl] = useState(check.sourceUrl);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      const ok = await onRun(() =>
        setVendorCheckFn({ data: { vendorId, key: check.key, state, note: noteText, sourceUrl: url } }),
      );
      if (ok) setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  const states: CheckState[] =
    check.key === "pricing" ? ["met", "missing"] : def.canSkip ? ["met", "missing", "concern", "na"] : ["met", "missing", "concern"];

  return (
    <li className="rounded-md bg-cream px-3 py-2" data-check={check.key} data-state={check.state}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {check.label}{" "}
            <span className={cn("text-xs uppercase tracking-[0.12em]", check.state === "met" ? "text-forest" : "text-subtle")}>
              {STATE_LABELS[check.state]} · {check.earned}/{check.points}
            </span>
          </p>
          <p className="text-sm text-muted">{check.status}</p>
          {check.note ? <p className="text-sm text-ink">Staff note: {check.note}</p> : null}
          {check.sourceUrl ? (
            <a href={check.sourceUrl} target="_blank" rel="noreferrer" className="break-all text-sm text-forest underline-offset-4 hover:underline">
              {check.sourceUrl}
            </a>
          ) : null}
          <p className="mt-1 text-xs text-subtle">Look for: {def.staff}</p>
        </div>
        {editable ? (
          <Button type="button" variant="ghost" onClick={() => setOpen((on) => !on)}>
            {open ? "Close" : check.key === "pricing" ? "Spot-check" : "Decide"}
          </Button>
        ) : null}
      </div>
      {open ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1">
            <Label htmlFor={`state-${vendorId}-${check.key}`} className="text-xs">
              {check.key === "pricing" ? "Public prices checked" : "Result"}
            </Label>
            <select
              id={`state-${vendorId}-${check.key}`}
              className={SELECT_CLASS}
              value={state}
              onChange={(event) => setState(event.target.value as CheckState)}
            >
              {states.map((value) => (
                <option key={value} value={value}>
                  {check.key === "pricing" ? (value === "met" ? "Yes, they are real" : "Not yet") : STATE_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1">
            <Label htmlFor={`url-${vendorId}-${check.key}`} className="text-xs">
              Source link
            </Label>
            <Input id={`url-${vendorId}-${check.key}`} value={url} placeholder="https://" onChange={(event) => setUrl(event.target.value)} />
          </div>
          <div className="grid gap-1 sm:col-span-2">
            <Label htmlFor={`note-${vendorId}-${check.key}`} className="text-xs">
              Note (the vendor does not see it)
            </Label>
            <Input id={`note-${vendorId}-${check.key}`} value={noteText} onChange={(event) => setNoteText(event.target.value)} />
          </div>
          <div>
            <Button type="button" disabled={busy} onClick={() => void save()}>
              {busy ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

function PriceTable({ vetting }: { vetting: Vetting }) {
  const { prices } = vetting;
  return (
    <div className="grid gap-1 text-sm">
      <p className="font-medium">Program prices against the vendor's public prices</p>
      <p className="text-muted">
        {prices.compared
          ? `${prices.compared} of ${prices.priced} priced items carry a public price. Average saving ${pct(prices.averageSaving)}; the bar is ${pct(PRICE_BAR)}.`
          : prices.priced
            ? `${prices.priced} items priced, none with a public price yet.`
            : "No program prices yet."}
      </p>
      {prices.lines.length ? (
        <div className="max-h-72 overflow-auto rounded-md bg-paper shadow-[var(--shadow-border)]">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-subtle">
              <tr>
                <th className="px-3 py-2 font-normal">Item</th>
                <th className="px-3 py-2 font-normal">Program</th>
                <th className="px-3 py-2 font-normal">Public</th>
                <th className="px-3 py-2 font-normal">Saving</th>
              </tr>
            </thead>
            <tbody>
              {prices.lines.map((line, index) => (
                <tr key={`${line.item}-${index}`} className="border-t border-rule">
                  <td className="px-3 py-2">
                    {line.item}
                    {line.source ? (
                      <>
                        {" "}
                        {/^https?:\/\//i.test(line.source) ? (
                          <a href={line.source} target="_blank" rel="noreferrer" className="text-forest underline-offset-4 hover:underline">
                            source
                          </a>
                        ) : (
                          <span className="text-subtle">({line.source})</span>
                        )}
                      </>
                    ) : null}
                  </td>
                  <td className="px-3 py-2">${line.program.toFixed(2)}</td>
                  <td className="px-3 py-2">${line.publicPrice.toFixed(2)}</td>
                  <td className={cn("px-3 py-2", line.program > line.publicPrice && "font-medium text-ink")}>
                    {pct((line.publicPrice - line.program) / line.publicPrice)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

function ResearchView({ research }: { research: DeskView["research"][string] }) {
  const { findings } = research;
  return (
    <div className="grid gap-2 rounded-md bg-paper p-3 text-sm shadow-[var(--shadow-border)]">
      <p className="text-xs text-subtle">
        Research {research.createdAt.slice(0, 16).replace("T", " ")} UTC{research.model ? ` · ${research.model}` : ""}
      </p>
      <p>
        Domain {findings.domain || "(none)"}:{" "}
        {findings.domainCreated
          ? `registered ${findings.domainCreated.slice(0, 10)}, ${findings.domainAgeDays} days ago${findings.domainAgeDays < 365 ? " (less than a year)" : ""}`
          : "registration date not found"}
        . Website: {findings.websiteStatus ? `answered ${findings.websiteStatus}` : findings.websiteError || "not checked"}.
      </p>
      {findings.ai.ran ? (
        <>
          {findings.ai.summary ? <p>{findings.ai.summary}</p> : null}
          {(
            [
              ["Identity", findings.ai.identity],
              ["Reviews", findings.ai.reviews],
              ["Public pricing", findings.ai.publicPricing],
            ] as const
          ).map(([label, value]) =>
            value ? (
              <p key={label}>
                <span className="font-medium">{label}:</span> {value}
              </p>
            ) : null,
          )}
          {findings.ai.concerns.length ? (
            <div>
              <p className="font-medium">To ask the vendor about</p>
              <ul className="list-disc pl-5">
                {findings.ai.concerns.map((concern) => (
                  <li key={concern}>{concern}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {findings.ai.sources.length ? (
            <details>
              <summary className="min-h-11 cursor-pointer py-2 text-forest">Pages it read ({findings.ai.sources.length})</summary>
              <ul className="grid gap-1">
                {findings.ai.sources.map((source) => (
                  <li key={source.url}>
                    <a href={source.url} target="_blank" rel="noreferrer" className="break-all text-forest underline-offset-4 hover:underline">
                      {source.title || source.url}
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          <p className="text-xs text-subtle">AI-gathered. Open the pages before deciding a check.</p>
        </>
      ) : findings.ai.error ? (
        <p className="text-xs text-subtle">{findings.ai.error}</p>
      ) : null}
    </div>
  );
}
