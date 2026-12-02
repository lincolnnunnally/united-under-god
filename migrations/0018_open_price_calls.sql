-- UUG SOURCE buying: open price calls (owner, 2026-12-02).
-- One standing bid per catalog that any program vendor may price, with no single
-- winner: every approved vendor's prices are listed, so buyers choose. Vendors
-- name their own product, unit, and item number, and may add items the list
-- does not have.
--
-- Applied by scripts/migrate.mjs on every build with DATABASE_URL (previews
-- included), so it is strictly additive and idempotent.

alter table source_bid_requests
  add column if not exists open_call boolean not null default false;
-- At most one open price call per catalog.
create unique index if not exists source_bid_requests_open_call_idx
  on source_bid_requests (category) where open_call;

-- A line the vendor added to an open call (not on the church spend list).
alter table source_bid_items
  add column if not exists added_by_vendor text not null default '';

-- The vendor's own product on a quote line.
alter table source_quote_lines
  add column if not exists product text not null default '';
alter table source_quote_lines
  add column if not exists sku text not null default '';
alter table source_quote_lines
  add column if not exists unit text not null default '';
alter table source_quote_lines
  add column if not exists min_order text not null default '';
