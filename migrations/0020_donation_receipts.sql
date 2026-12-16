-- Donation receipts: one row per Stripe Checkout session we have receipted.
--
-- A gift on /give is a Stripe Checkout session (metadata kind=donation). The
-- webhook sends United Under God's own receipt (legal name, EIN, amount,
-- date, and the no-goods-or-services statement) the moment Stripe reports the
-- payment, and an hourly sweep sends any it missed. This table is what makes
-- that exactly once: a row is written before the email goes, and removed
-- again if the email fails, so the next try sends it.
--
-- Applied by scripts/migrate.mjs on every build that has DATABASE_URL,
-- preview builds included. Strictly additive and idempotent: one new table,
-- create table if not exists. Nothing existing is changed.

create table if not exists uug_donation_receipts (
  session_id text primary key,
  email text not null default '',
  amount_cents integer not null default 0,
  monthly boolean not null default false,
  paid_at timestamptz,
  sent_at timestamptz not null default now()
);
