-- Donation receipts: tell a claim from a sent receipt, so a claim that never finished can be
-- taken again (review of #79). 0020 wrote the row before the email; if the function stopped
-- between the two, or the cleanup delete failed, the gift would never be receipted.
--
--   sent       true once the receipt email was accepted
--   claimed_at when a sender last took the gift; a claim with sent = false older than ten
--              minutes may be taken again
--
-- Strictly additive and idempotent: two columns with constant defaults, add column if not
-- exists. Rows from 0020 (none had been written in production) read as sent.

alter table uug_donation_receipts
  add column if not exists sent boolean not null default true;
alter table uug_donation_receipts
  add column if not exists claimed_at timestamptz not null default now();
