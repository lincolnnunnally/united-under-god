# Buying catalog outreach: churches, associations and vendors at the same time

Owner, 2026-12-02: "We're going to start using emails as something personal or something short and
sweet." The emails:

1. **From United Under God, to dealers and manufacturers:** would you like to sell to this
   segment? Here's a link to enter your best prices. Not one winner; competitors are invited too.
2. **From ChurchConnect, to associations:** the buying catalogs, and the prices we are gathering,
   are free for them and their churches inside ChurchConnect.
3. **From United Under God, to copier leasing companies** (added 2026-12-03, below): sign the
   program's lease terms once, for every program lease.
4. **To churches** (added 2026-12-03, below): the catalogs are open to them.

Statewide bodies (state conventions, dioceses, conferences) have their own note and list:
ChurchConnect `docs/outreach/STATE_BODIES_BUYING_PROGRAM.md`.

## Order: all at once (owner, 2026-12-03)

The first plan (2026-12-02) wrote to vendors for two to three weeks before associations, so that
associations would open a catalog with prices already in it. The owner changed this on 2026-12-03:

> "All this is managed through United Under God but available through other channels like
> ChurchConnect, Operate, Commons, etc. Once this is in the works we need to email churches,
> associations (local and statewide) about participating and simultaneously contact dealers of these
> various products and services about signing up."

So write to churches, local associations, statewide bodies, dealers and leasing companies in the same
weeks. Each side is the reason the other joins: a statewide body's support is what makes a maker
publish a price, and dealers listing is what gives churches something to see. Never tell one side the
other has already signed: say who we are asking, not who has said yes.

"Once this is in the works" for copiers means: the program terms are on `/buying/printing-copiers`
(done 2026-12-03), and the lease addendum (`docs/buying/copier-lease-addendum.md`) is written. Owner,
2026-12-03: "I'm not worried about having a lawyer review it and we're just gonna go ahead with our best
attempt." Leasing companies can be asked now.

## How to send

**Sending addresses (owner, 2026-12-03):** "set up ChurchConnect.Cloud to send emails from to the churches
about signing up for the buying group ... send emails from United Under God to the dealers and
manufacturers but if those don't work ... we-succeed.org email addresses."

| Who | From | State on 2026-12-03 |
|---|---|---|
| Churches and associations | a person's mailbox at churchconnect.cloud | Mail is set up (Spacemail DKIM). The domain had **two** SPF records, which makes SPF fail for every message; merged into one on 2026-12-03 and a monitor-only DMARC record added. On 2026-12-04 every DreamHost record was removed (owner: "we are only using Resend"), so incoming mail goes to Spacemail only, and SPF is `v=spf1 include:spf.spacemail.com ~all`. Program mail from the apps goes out through Resend. |
| Dealers, manufacturers, leasing companies | the owner's unitedundergod.org mailbox | Works for recipients whose mail is not hosted by Google (`mail_host` column). |
| Google-hosted dealers (`mail_host` = google) | we-succeed.org, once it has a mailbox | No mail set up yet: no MX, SPF or DKIM records. Until then, an address already used for real mail. |

churchconnect.cloud is also the app's own mail domain (`support@`, `info@` and `notifications@` in
ChurchConnect code). In November Google came to distrust the whole unitedundergod.org name, not only
the outreach addresses (ChurchConnect `LEARNINGS.md`, 2026-11-16), so treat churchconnect.cloud the same
way: a person's notes, a handful a day, to churches with a reason to hear (their association passed it
on, or they use ChurchConnect), and stop at the first sign of spam placement. The automatic bulk sender
stays paused (`outreach_paused`) unless the owner turns it back on.

- **By hand, from your own mailbox, a few a day.** Mail from unitedundergod.org has been landing in
  Gmail spam since 2026-11-16 (ChurchConnect `docs/outreach/LEARNINGS.md`), and the bulk sender is
  paused. A real note from a real person, a handful at a time, is the email the owner asked for and
  the kind least likely to be filtered.
- **Check who hosts the recipient's mail first.** That spam rating is Google's own, so it hurts mail
  delivered into Google (Gmail and Google Workspace), not mail delivered to Microsoft or other hosts.
  `vendor-emails.csv` has a `mail_host` column for every email address (from
  `node scripts/vendor-mail-hosts.mjs`, which reads each domain's public MX record):
  - `microsoft` or `other`: send from your unitedundergod.org mailbox.
  - `google`: send from we-succeed.org once it has a mailbox, or meanwhile from an address you already
    use for real mail, so the note isn't filtered on unitedundergod.org's rating.
- **Phone or contact form** for vendors with no published email (the `how` column says which). The
  same words work read aloud or pasted into a form.
- One note per company or association, no automated follow-up sequence.
- Every note carries the postal address and a way to say no (CAN-SPAM): both are in the drafts.
- Anyone who says no goes on the suppression list (ChurchConnect `outreach_suppressions`).

## Rules for the words (same as /buying/sell-to-churches)

- The church count is churches **listed in our directory** (343,000+ on 2026-12-02). They have not
  signed up and are not obliged to buy. Never call them members or customers.
- No promise of sales, revenue, or a number of orders.
- The fee is said plainly: 10% of what buyers pay the vendor through the program, nothing to list.

---

## Email 1: to a dealer or manufacturer (from United Under God)

**Subject:** Your best prices, in front of churches and ministries

> Hi {first name},
>
> I'm Lincoln Nunnally with United Under God. We keep free buying catalogs for churches, charities,
> and Christian organizations, so they can find what they need at a fair price without running their
> own bids.
>
> Would {company} like to sell {catalog, in lower case} to them? Here's where to enter your best
> prices: {https://www.unitedundergod.org/buying/prices/<catalog id>}
>
> There's no single winner. Every approved vendor is listed side by side and buyers choose, some on
> price, some on a family-owned or local company. We're inviting your competitors too, so lead with
> your best price. Our church directory lists more than 340,000 churches, and the catalogs are open
> to all of them. Listing is free; we receive 10% only on sales made through the program.
>
> Our aim is simple: make buying easier for these organizations and give them the product of their
> choice.
>
> Thank you,
> Lincoln Nunnally
> United Under God · 703 Green Street, Vidalia, GA 30474
> If you'd rather not hear from us, reply "no thanks" and we won't write again.

Suppliers already on a Georgia statewide contract are listed in `docs/campaigns/ga-statewide-contracts.csv`
(all 493 active contracts, from the DOAS "SPD Report of Active Statewide Contracts", effective
2026-07-27: https://doas.ga.gov/sites/default/files/2024-10/Report%20of%20Active%20Statewide%20Contracts%2010152024.pdf).
The report names each supplier but not its contact; the contacts come from each supplier's own pages
(notes start with `[GA SWC <contract number>]`). The registry's supplier search is behind a CAPTCHA and
GA@WORK needs a state login, so neither is scraped.

The vendor list is `docs/campaigns/vendor-prospects.csv` (public business contacts only, each with
the page it came from). `docs/campaigns/vendor-emails.csv` has each note filled in.

## Email 2: to an association (from ChurchConnect)

**Subject:** Group prices for the churches in {association}

> Hi {first name},
>
> I'm Lincoln Nunnally with ChurchConnect. With United Under God we keep buying catalogs for
> churches: dealers and manufacturers list their best prices side by side, and each church compares
> and buys from the one it chooses, the lowest price, the nearest, or a family-owned company.
>
> The catalogs are free for {association} and every one of its churches, on every ChurchConnect
> plan. We're asking suppliers for their best prices now, catalog by catalog:
> https://www.unitedundergod.org/buying
>
> If your churches buy something you'd like priced, tell me and I'll put it in front of the vendors.
> Would it help if I shared this with your pastors, or would you rather pass it along yourself?
>
> Lincoln Nunnally
> ChurchConnect · 703 Green Street, Vidalia, GA 30474
> If you'd rather not hear from us, reply "no thanks" and we won't write again.

The association list is ChurchConnect `docs/outreach/georgia-baptist-ams-contacts.csv` (127
contacts from the Georgia Baptist AMS public address list). Each note filled in:
ChurchConnect `docs/outreach/ga-baptist-ams-catalog-emails.csv`. The five associations in the August
ChurchConnect pilot (Mid-State, Laurens, Dodge, Ebenezer, Washington) get this note too; it is a
different offer.

## Email 3: to a copier leasing company (from United Under God)

Most copier leases are written by the dealer but owned by a leasing company (a maker's finance arm,
a bank, or an independent lessor), even when the dealer's name is on the form. The leasing company has
to agree to the program's end-of-term terms. Ask it once, for every program lease. The list is
`docs/campaigns/copier-lessors.csv`. Each note is filled in, in `vendor-emails.csv` (catalog
`copier-leasing`).

**Subject:** Month-to-month end of term on church copier leases

> Hi {first name},
>
> I'm Lincoln Nunnally with United Under God. We run a buying program for churches with published
> copier prices: a church sees the price, the per-page rates and its monthly payment before it calls a
> dealer, and the dealer only schedules delivery and completes the lease.
>
> The program has one lease term that matters most to churches: when the term ends, the lease goes
> month to month at the same payment, with no automatic renewal and no penalty for keeping the copier
> longer. Several leasing companies already go month to month on their standard form; we'd like it
> on every program lease, without a renewal for a further year or a notice deadline a church can miss.
>
> Would {company} agree to that option on every lease that carries our program reference, so dealers
> don't have to arrange it one lease at a time? It's a one-page agreement, and I'd be glad to send it.
> It would also help to publish your rate factors beside the prices, so churches see a real monthly
> payment.
>
> Thank you,
> Lincoln Nunnally
> United Under God · 703 Green Street, Vidalia, GA 30474
> If you'd rather not hear from us, reply "no thanks" and we won't write again.

When a leasing company says yes, send Part A of the addendum (`docs/buying/copier-lease-addendum.md`).

**Dealers.** Georgia copier dealers are in `docs/campaigns/ga-copier-dealers.csv` (20 dealers). Twelve
come from Canon's published Georgia reseller list, with the named contact and email from that list.
Five say they serve churches. RJ Young and Novatech are also in `vendor-prospects.csv`, so send them
one note, not two. They get Email 1, linking the copier catalog
(`https://www.unitedundergod.org/buying/prices/printing-copiers`). Wilkes Office Machine Co. is in
Vidalia.

## Email 4: to a church (from ChurchConnect)

Cold email to churches from the directory stopped on 2026-11-18 (owner; ChurchConnect `outreach_paused`),
so this note is **not** sent to the 340,000-church directory. It goes only to churches that already know
us or asked:

- churches that use ChurchConnect, or that wrote to us;
- churches an association or statewide body has passed it to (Email 2, and ChurchConnect
  `docs/outreach/STATE_BODIES_BUYING_PROGRAM.md`, ask them to share it with their pastors);
- a pastor who asks after seeing the catalog through their association.

Most churches will hear about the catalogs from their association or state body, not from us. That is
the path that reaches them without cold email. Check ChurchConnect `outreach_suppressions` before
writing to anyone.

**Subject:** Copier prices you can see before you call

> Hi {first name},
>
> I'm Lincoln Nunnally with ChurchConnect. Most churches lease a copier without ever seeing a price
> list, and many are still paying on a lease that renewed itself.
>
> With United Under God we keep free buying catalogs for churches. In the copier catalog the price and
> per-page rates are published, nobody needs to negotiate with a sales rep, and when the lease ends it
> goes month to month with no penalty for keeping the copier:
> https://www.unitedundergod.org/buying/printing-copiers
>
> When is {church}'s copier lease up? If it's within the year, I'm glad to help you compare.
>
> Lincoln Nunnally
> ChurchConnect · 703 Green Street, Vidalia, GA 30474
> If you'd rather not hear from us, reply "no thanks" and we won't write again.

Don't send this note until at least one copier dealer has published a price in the catalog, so the
link shows what it promises.

## Email 5: the free price check (from ChurchConnect)

Owner, 2026-12-04: churches, offices and ministries pay too much and don't know it, because they stay
with one supplier for years. The price check (`/buying/price-check`) lets them type what they pay and
see, line by line, where a program price is lower and how to get it. A good price they already have can
become a lead: with the agreement they tick, we may ask that supplier to offer it to other churches. We
never name the church or say what it pays. A line with no program price becomes a need with one click,
which brings vendors real bids.

**Same audience as Email 4, and the same rule:** no cold email to the directory. Send it to churches
that use ChurchConnect or wrote to us, and give it to associations and statewide bodies to pass on
(it fits under Email 2: "Would it help if I shared this with your pastors?"). Check
`outreach_suppressions` first.

**Subject:** Is {church} paying too much for paper and toner?

> Hi {first name},
>
> I'm Lincoln Nunnally with ChurchConnect. Most churches buy paper, toner, and supplies from the same
> place for years and never find out what other churches pay.
>
> We made a free price check. Type in what you pay from your last few bills, and it shows you line by
> line where you could pay less and how to get that price:
> https://www.unitedundergod.org/buying/price-check
>
> What you share helps other churches too. If you already have a good price, we may ask that supplier
> to offer it to other churches. We never name your church or tell anyone what you pay.
>
> Lincoln Nunnally
> ChurchConnect · 703 Green Street, Vidalia, GA 30474
> If you'd rather not hear from us, reply "no thanks" and we won't write again.

Words: never promise an amount or a percentage of savings in the email itself; the page shows only real
figures from published program prices. Until a catalog has prices, most lines will show "no program price
yet" and offer quotes. That is still useful, and it is what turns a church's need into a vendor's bid.

## When dealer executives answer (owner, 2026-12-03)

The owner is writing one email to executives at large office-technology dealers. The two links to
put in it:

- What we are asking and what it costs: https://www.unitedundergod.org/buying/sell-to-churches
- Where they enter their catalog: https://www.unitedundergod.org/buying/prices (pick a catalog,
  sign up once, then price item by item or upload a filled spreadsheet)

What happens when they act, tested live on 2026-12-03 (a test dealer signed up, got the sign-in
email, signed in, saved a copier price; the test rows were then deleted):

| They do | The owner gets |
|---|---|
| Reply to the owner's email | The reply, in the owner's own inbox |
| Sign up | "New vendor sign-up: <company>" at lincoln@unitedundergod.org, with a desk link to approve |
| Save prices | "Prices to review: <company>, <catalog>" (or "Prices listed" once approved) |
| Upload a file in the portal (brochure, PDF price list) | "<kind> uploaded: <company>", with a link to the file (open it signed in as staff) |

The sign-in email comes from no-reply@emails.unitedundergod.org with replies going to the owner.
Its link works once, for 20 minutes; a dealer who comes back later asks for a new one on the
same page. Nothing is listed until the owner approves the company on /buying/desk, so approve
quickly.

Entering prices is the dealer's job, not ours (owner, 2026-12-04). A PDF price list stays on the
dealer's page as a reference only: churches search and compare entered prices, not PDFs. Do not
offer to enter a dealer's prices for them.

A copier dealer's part, said plainly in the email and on the copier catalog: the price of the
equipment (to buy, or to lease), installation, maintenance (a service agreement, priced per page),
and each toner cartridge. Churches order from the dealer directly; the dealer delivers, installs,
and services, and pays the program fee on what churches pay it.

## Vendor slots and program suppliers (owner, 2026-12-04)

The owner may make one dealer the sole supplier of a catalog in the states it can service (first
case: a large copier dealer, if its prices for equipment, service and toner are good enough). On
`/buying/desk`, under **Vendor slots**:

- **Name a program supplier**: pick an approved vendor in the catalog and the states it supplies
  alone (they start as the states it serves). Two suppliers cannot share a state in one catalog.
  In those states churches see that vendor's prices and listing only; every other state lists
  every approved vendor that serves it, so local and regional dealers cover the rest. **End** puts
  the state back to everyone.
- **Close to new vendors**: new sign-ups, category requests and first price lists for that catalog
  are refused with "not taking new vendors right now" plus the owner's note. Vendors already in
  it keep their listing and can still lower prices. **Open** reverses it.

Territory is by state. A vendor's cities, counties or ZIP codes (its "places") are shown on its
listing but are not used to decide who a church sees.

Before writing to a dealer in a catalog that has a program supplier, do not use Email 1's "There's
no single winner" line for a dealer whose states are all supplied: it is not true there. Say instead
that the catalog has a program supplier in those states and is taking vendors for the others (or
that it is closed, if it is).

## What to record

When a note is sent, mark it (`campaign_status` in the CSV). Watch `/buying/prices` for vendors
pricing and the catalog pages for prices. Log what worked in the LPL discoverability playbook,
section 6.
