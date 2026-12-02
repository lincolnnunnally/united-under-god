import { VENDOR_TRAITS, traitLabels } from "@/lib/vendor-store";
import { cn } from "@/lib/utils";

/**
 * "About your business" checkboxes (owner, 2026-12-02): buyers may choose a
 * family-owned or Christian-owned company even if it costs a little more.
 * Posts each picked key as `traits`; read it with FormData.getAll("traits").
 */
export function VendorTraitsFieldset({ defaultValue = [] }: { defaultValue?: string[] }) {
  const picked = new Set(defaultValue);
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 font-display text-xl">About your business</legend>
      <p className="text-sm text-muted">
        Not every buyer picks the lowest price. Tick what is true of your company; buyers see it on
        the catalogs. Optional.
      </p>
      <div className="grid gap-1 sm:grid-cols-2">
        {VENDOR_TRAITS.map((trait) => (
          <label key={trait.key} className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="traits"
              value={trait.key}
              defaultChecked={picked.has(trait.key)}
              className="size-4 accent-[var(--color-forest)]"
            />
            {trait.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The vendor's own description of its business, as small tags. */
export function VendorTraitTags({ traits, className }: { traits: string[]; className?: string }) {
  const labels = traitLabels(traits);
  if (!labels.length) return null;
  return (
    <ul className={cn("flex flex-wrap gap-2", className)} aria-label="How the vendor describes its business">
      {labels.map((label) => (
        <li key={label} className="rounded-full bg-paper px-3 py-1 text-xs font-medium text-ink shadow-[var(--shadow-border)]">
          {label}
        </li>
      ))}
    </ul>
  );
}
