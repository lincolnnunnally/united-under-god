-- UUG SOURCE buying: how a vendor describes its business beyond price
-- (owner, 2026-12-02: "not everyone is interested in just buying from the
-- lowest price. Buyers may want to order from family owned companies even if
-- it costs a little bit more"). Keys from VENDOR_TRAITS in src/lib/vendor-store.ts.
--
-- Applied by scripts/migrate.mjs on every build with DATABASE_URL (previews
-- included), so it is strictly additive and idempotent.
alter table source_vendors
  add column if not exists traits jsonb not null default '[]'::jsonb;
