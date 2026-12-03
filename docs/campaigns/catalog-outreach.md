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

- **By hand, from your own mailbox, a few a day.** Mail from unitedundergod.org has been landing in
  Gmail spam since 2026-11-16 (ChurchConnect `docs/outreach/LEARNINGS.md`), and the bulk sender is
  paused. A real note from a real person, a handful at a time, is the email the owner asked for and
  the kind least likely to be filtered.
- **Check who hosts the recipient's mail first.** That spam rating is Google's own, so it hurts mail
  delivered into Google (Gmail and Google Workspace), not mail delivered to Microsoft or other hosts.
  `vendor-emails.csv` has a `mail_host` column for every email address (from
  `node scripts/vendor-mail-hosts.mjs`, which reads each domain's public MX record):
  - `microsoft` or `other`: send from your unitedundergod.org mailbox.
  - `google`: send from a different address you already use for real mail, so the note isn't filtered
    on the domain's rating. Never a newly made domain or mailbox for this (ChurchConnect
    `LEARNINGS.md`: a clean domain is kept for wanted mail).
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

## What to record

When a note is sent, mark it (`campaign_status` in the CSV). Watch `/buying/prices` for vendors
pricing and the catalog pages for prices. Log what worked in the LPL discoverability playbook,
section 6.
