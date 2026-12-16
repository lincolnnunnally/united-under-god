-- Vendor vetting and grading (owner, 2026-12-11): "we do not want to blindly deny
-- vendors ... we want to say we have worked to help your church get better pricing
-- and vetted the vendors."
--
-- Applied by scripts/migrate.mjs on every build that has DATABASE_URL, preview
-- builds included, so it is strictly additive and idempotent: new columns with
-- defaults, new tables and indexes (if not exists). Nothing is dropped, renamed,
-- retyped or rewritten; code already deployed never reads these.

-- The vendor's own public price for a line it priced for the program, and where
-- that public price is posted (a link or "our price list"). The grade compares
-- the program price with it. Text, like unit_price.
alter table source_quote_lines add column if not exists public_price text not null default '';
alter table source_quote_lines add column if not exists public_source text not null default '';

-- Two church or nonprofit customers the vendor names for us to call.
alter table source_vendors add column if not exists vetting_references text not null default '';
alter table source_vendors add column if not exists vetting_references_at timestamptz;

-- One row per vendor per check, decided by staff. state: met | missing | concern | na.
-- The covenant and price checks are computed and never stored here.
create table if not exists source_vendor_checks (
  vendor_id text not null,
  check_key text not null,
  state text not null default 'missing',
  note text not null default '',
  source_url text not null default '',
  checked_by text not null default '',
  checked_at timestamptz not null default now(),
  primary key (vendor_id, check_key)
);

-- Each research run: the automatic facts (domain age, website answers) and, when
-- AI is set up, what a web search found, with its sources. Staff read it and
-- decide each check themselves; nothing here changes a check on its own.
create table if not exists source_vendor_research (
  id text primary key,
  vendor_id text not null,
  model text not null default '',
  findings jsonb not null default '{}'::jsonb,
  created_by text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists source_vendor_research_vendor_idx
  on source_vendor_research (vendor_id, created_at desc);

-- Every AI call this app makes, as the provider reported it (AppEngine
-- source-of-truth/ai-runtime-standard.md, rule 6).
create table if not exists uug_ai_calls (
  id text primary key,
  feature text not null,
  provider text not null,
  model text not null default '',
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  web_searches integer not null default 0,
  ok boolean not null default false,
  error text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists uug_ai_calls_created_idx on uug_ai_calls (created_at desc);
