# Buying catalog outreach: vendors first, then associations

Owner, 2026-12-02: "We're going to start using emails as something personal or something short and
sweet." Two emails:

1. **From United Under God, to dealers and manufacturers:** would you like to sell to this
   segment? Here's a link to enter your best prices. Not one winner; competitors are invited too.
2. **From ChurchConnect, to associations:** the buying catalogs, and the prices we are gathering,
   are free for them and their churches inside ChurchConnect.

## Order: vendors first

Associations should open a catalog that already has prices in it. Write to vendors first (two to
three weeks), then associations, starting with the catalogs that have the most vendors priced
(`/buying/prices` shows the count on each catalog).

## How to send

- **By hand, from your own mailbox, a few a day.** Mail from unitedundergod.org has been landing in
  Gmail spam since 2026-11-16 (ChurchConnect `docs/outreach/LEARNINGS.md`), and the bulk sender is
  paused. A real note from a real person, a handful at a time, is the email the owner asked for and
  the kind least likely to be filtered.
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

## What to record

When a note is sent, mark it (`campaign_status` in the CSV). Watch `/buying/prices` for vendors
pricing and the catalog pages for prices. Log what worked in the LPL discoverability playbook,
section 6.
