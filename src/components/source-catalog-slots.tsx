import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  addCatalogSupplierFn,
  endCatalogSupplierFn,
  readCatalogSlotsDeskFn,
  setCatalogEnrollmentFn,
  type CatalogSlotsDesk,
} from "@/lib/catalog-slot-actions";
import { controlFor, describeStates } from "@/lib/catalog-slots";
import { openCallCategories } from "@/lib/open-call-catalog";
import { US_STATES } from "@/lib/vendor-store";

const SELECT_CLASS =
  "min-h-11 w-full rounded-md bg-paper px-3.5 text-base text-ink shadow-[var(--shadow-border)] outline-none focus-visible:shadow-[0_0_0_2px_var(--color-forest)] disabled:opacity-50 md:text-sm";

/**
 * Vendor slots on the desk (owner, 2026-12-04): open or close each catalog to
 * new vendors, and name a program supplier for the states it can service. In a
 * supplier's states churches see that vendor only; everywhere else every
 * approved vendor that serves the state is listed. Staff only.
 */
export function CatalogSlotsSection() {
  const [desk, setDesk] = useState<CatalogSlotsDesk | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    readCatalogSlotsDeskFn()
      .then(setDesk)
      .catch((err) => setError(err instanceof Error ? err.message : "Vendor slots did not load."));
  }, []);

  async function run(work: () => Promise<CatalogSlotsDesk>) {
    setError("");
    setBusy(true);
    try {
      setDesk(await work());
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not save.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      id="vendor-slots"
      className="mt-8 scroll-mt-24 rounded-xl bg-cream p-5 shadow-[var(--shadow-border)]"
      data-catalog-slots=""
    >
      <h2 className="font-display text-xl">Vendor slots</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        Close a catalog to stop new vendors joining it; vendors already in it keep their listing and
        can still lower their prices. Name a program supplier for the states it can service:
        churches in those states see that vendor only, and every other state lists every vendor that
        serves it.
      </p>
      {error ? (
        <p className="mt-2 text-sm text-ink" role="alert">
          {error}
        </p>
      ) : null}
      {!desk ? (
        <p className="mt-2 text-sm text-muted">Loading…</p>
      ) : (
        <ul className="mt-4 divide-y divide-rule">
          {openCallCategories().map((category) => {
            const control = controlFor(desk.controls, category.id);
            const closed = control.enrollment === "closed";
            const candidates = desk.vendors.filter((vendor) =>
              vendor.catalogs.includes(category.id),
            );
            return (
              <li key={category.id} className="py-3" data-catalog-slot={category.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-ink">{category.name}</p>
                    <p className="text-sm text-muted">
                      {closed ? "Closed to new vendors" : "Open to new vendors"}
                      {control.note ? ` · ${control.note}` : ""}
                      {` · ${candidates.length} approved ${candidates.length === 1 ? "vendor" : "vendors"}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busy}
                      onClick={() =>
                        void run(() =>
                          setCatalogEnrollmentFn({
                            data: {
                              categoryId: category.id,
                              enrollment: closed ? "open" : "closed",
                              note: "",
                            },
                          }),
                        )
                      }
                    >
                      {closed ? "Open to new vendors" : "Close to new vendors"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={busy}
                      onClick={() =>
                        setOpen((current) => (current === category.id ? null : category.id))
                      }
                    >
                      {open === category.id ? "Done" : "Suppliers and note"}
                    </Button>
                  </div>
                </div>
                {control.suppliers.length ? (
                  <ul className="mt-2 grid gap-1 text-sm">
                    {control.suppliers.map((supplier) => (
                      <li key={supplier.id} className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-ink">
                          Program supplier: {supplier.company}
                        </span>
                        <span className="text-muted">
                          in {describeStates(supplier.states, 8)}
                          {supplier.note ? ` · ${supplier.note}` : ""}
                        </span>
                        <button
                          type="button"
                          className="text-forest underline-offset-4 hover:underline disabled:opacity-50"
                          disabled={busy}
                          onClick={() => {
                            if (
                              !window.confirm(
                                `End ${supplier.company} as program supplier? Every vendor will be listed in its states again.`,
                              )
                            )
                              return;
                            void run(() =>
                              endCatalogSupplierFn({ data: { supplierId: supplier.id } }),
                            );
                          }}
                        >
                          End
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {open === category.id ? (
                  <SlotEditor
                    categoryId={category.id}
                    note={control.note}
                    enrollment={control.enrollment}
                    candidates={candidates}
                    taken={new Set(control.suppliers.flatMap((supplier) => supplier.states))}
                    busy={busy}
                    onRun={run}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function SlotEditor({
  categoryId,
  note,
  enrollment,
  candidates,
  taken,
  busy,
  onRun,
}: {
  categoryId: string;
  note: string;
  enrollment: "open" | "closed";
  candidates: CatalogSlotsDesk["vendors"];
  taken: Set<string>;
  busy: boolean;
  onRun: (work: () => Promise<CatalogSlotsDesk>) => Promise<boolean>;
}) {
  const [draftNote, setDraftNote] = useState(note);
  const [vendorId, setVendorId] = useState("");
  const [states, setStates] = useState("");
  const [supplierNote, setSupplierNote] = useState("");

  function pick(id: string) {
    setVendorId(id);
    const vendor = candidates.find((row) => row.id === id);
    if (!vendor) return setStates("");
    // Start from where the vendor serves, less states another supplier already has.
    const area = vendor.nationwide ? US_STATES.map((state) => state.code) : vendor.states;
    setStates(area.filter((code) => !taken.has(code)).join(", "));
  }

  return (
    <div className="mt-3 grid gap-4 rounded-lg bg-paper p-4 shadow-[var(--shadow-border)]">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void onRun(() =>
            setCatalogEnrollmentFn({ data: { categoryId, enrollment, note: draftNote } }),
          );
        }}
      >
        <div className="grid min-w-64 flex-1 gap-1.5">
          <Label htmlFor={`slot-note-${categoryId}`}>Note vendors see with the status</Label>
          <Input
            id={`slot-note-${categoryId}`}
            value={draftNote}
            maxLength={300}
            placeholder="Reopens in March."
            onChange={(event) => setDraftNote(event.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary" disabled={busy}>
          Save note
        </Button>
      </form>

      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const list = states.split(/[\s,;]+/).filter(Boolean);
          void onRun(() =>
            addCatalogSupplierFn({
              data: { categoryId, vendorId, states: list, note: supplierNote },
            }),
          ).then((ok) => {
            if (ok) {
              setVendorId("");
              setStates("");
              setSupplierNote("");
            }
          });
        }}
      >
        <p className="text-sm font-medium text-ink">Name a program supplier</p>
        {candidates.length === 0 ? (
          <p className="text-sm text-muted">No approved vendor is in this catalog yet.</p>
        ) : (
          <>
            <div className="grid gap-1.5">
              <Label htmlFor={`slot-vendor-${categoryId}`}>Vendor</Label>
              <select
                id={`slot-vendor-${categoryId}`}
                className={SELECT_CLASS}
                value={vendorId}
                onChange={(event) => pick(event.target.value)}
                required
              >
                <option value="">Choose an approved vendor</option>
                {candidates.map((vendor) => (
                  <option key={vendor.id} value={vendor.id}>
                    {vendor.company} ({vendor.nationwide ? "nationwide" : vendor.states.join(", ")})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`slot-states-${categoryId}`}>
                States it supplies alone (state codes)
              </Label>
              <Input
                id={`slot-states-${categoryId}`}
                value={states}
                placeholder="GA, FL, SC"
                onChange={(event) => setStates(event.target.value)}
                required
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`slot-why-${categoryId}`}>Note (why, for the desk)</Label>
              <Input
                id={`slot-why-${categoryId}`}
                value={supplierNote}
                maxLength={300}
                placeholder="Best prices on equipment, service, and toner"
                onChange={(event) => setSupplierNote(event.target.value)}
              />
            </div>
            <div>
              <Button type="submit" disabled={busy || !vendorId}>
                Name supplier
              </Button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
