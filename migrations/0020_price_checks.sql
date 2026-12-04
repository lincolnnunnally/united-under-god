-- Price check (owner, 2026-12-04): a church, ministry, or Christian-owned
-- business tells us what it buys, from whom, and what it pays. Its private
-- page (/buying/price-check/<token>) compares each line with the program
-- prices in the buying book, read live, so a line with no program price today
-- shows the saving on the day one is published.
--
--   * a line paying more than a program price: we show how to get the lower one;
--   * a line with a good price: with the agreement the person ticked, the desk
--     may ask that supplier to offer it to other churches through the program;
--   * a line with no program price: one click turns it into a need to bid out
--     (source_church_needs), and need_id records it.
--
-- Applied by scripts/migrate.mjs on every build that has DATABASE_URL,
-- preview builds included, so it reaches the production database on the
-- first preview build of the branch that adds it. It is therefore strictly
-- additive and idempotent: two new tables and their indexes, all "if not
-- exists". Nothing is dropped, renamed, retyped, or rewritten, and no existing
-- row is changed. need_id is plain text with no foreign key, so a closed or
-- deleted need leaves the check readable. Code already deployed never reads
-- these tables; running the file twice changes nothing.

create table if not exists source_price_checks (
  id text primary key,
  -- The private link. Kept as given (not hashed) so the desk can send it again.
  token text not null,
  -- church | ministry | business (church-needs ORG_KINDS)
  org_kind text not null default 'church',
  org_name text not null default '',
  contact_name text not null default '',
  email text not null default '',
  phone text not null default '',
  city text not null default '',
  state text not null default '',
  zip text not null default '',
  -- When the person ticked the sharing agreement (required to send).
  agreed_at timestamptz,
  ip text not null default '',
  created_at timestamptz not null default now()
);
create unique index if not exists source_price_checks_token_idx
  on source_price_checks (token);
create index if not exists source_price_checks_created_idx
  on source_price_checks (created_at desc);
create index if not exists source_price_checks_ip_idx
  on source_price_checks (ip, created_at);

create table if not exists source_price_check_lines (
  id text primary key,
  check_id text not null references source_price_checks (id) on delete cascade,
  sort_order integer not null default 0,
  -- church-spend category and item ids ('' = something not on the list).
  category text not null default '',
  catalog_item text not null default '',
  description text not null default '',
  supplier text not null default '',
  unit text not null default '',
  -- What they pay per unit, as cleanPrice stores it ("12.50").
  unit_price text not null default '',
  -- How many units each time they buy, and how often (church-spend FREQUENCIES).
  quantity text not null default '',
  frequency text not null default '',
  -- The need this line became when they asked for quotes ('' = not asked).
  need_id text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists source_price_check_lines_check_idx
  on source_price_check_lines (check_id, sort_order);
