-- UUG SOURCE buying: open and close vendor slots per catalog, and program
-- suppliers by area (owner, 2026-12-04).
--
-- Enrollment: whether a catalog is taking new vendors. Vendors already in a
-- closed catalog keep their listing and can still change their prices.
--
-- Program supplier: a vendor the owner chose as the one supplier of a catalog
-- in some states (for example a copier dealer whose prices were good enough).
-- In those states churches see that vendor's prices and listing only; in
-- every other state the catalog lists every approved vendor, as before.
--
-- Applied by scripts/migrate.mjs on every build with DATABASE_URL (previews
-- included), so it is strictly additive and idempotent.

create table if not exists source_catalog_settings (
  category text primary key,
  enrollment text not null default 'open' check (enrollment in ('open', 'closed')),
  -- Shown to vendors with the status, e.g. "Reopens in March".
  note text not null default '',
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists source_catalog_suppliers (
  id text primary key,
  category text not null,
  vendor_id text not null,
  -- Two-letter state codes the vendor supplies alone.
  states jsonb not null default '[]'::jsonb,
  note text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  ended_by text not null default ''
);

create index if not exists source_catalog_suppliers_active_idx
  on source_catalog_suppliers (category) where ended_at is null;
