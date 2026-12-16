-- Meetups (owner, 2026-12-11): the pastor fellowship engine now runs every kind of meetup
-- (pastor coffee, coffee & connect, serve day, volunteer together, one-on-one), each under its
-- own name, so people near each other can meet and belong.
--
--   kind   which meetup a person said yes to; every row before this is a pastor coffee
--   about  "What do you enjoy, or want to talk about?", so people with something in common
--          can be put together
--
-- Areas stay one table: a kind other than pastor coffee keys its area "<kind>|<area>"
-- (src/lib/fellowship.ts meetupAreaFor), so no key changes shape.
--
-- Strictly additive and idempotent: two columns with constant defaults.

alter table uug_fellowship_interest
  add column if not exists kind text not null default 'pastor-coffee';
alter table uug_fellowship_interest
  add column if not exists about text not null default '';
