import { createFileRoute, Link } from "@tanstack/react-router";
import { DonorBenefits } from "@/components/donor-benefits";
import { DonorForm } from "@/components/donor-form";
import { ImpactCalculator } from "@/components/impact-calculator";
import { StoreCalculator } from "@/components/store-calculator";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import { PLENTY_URL } from "@/lib/content";
import { pageHead, serviceJsonLd } from "@/lib/seo";

export const Route = createFileRoute("/pantry")({
  component: PantryPage,
  head: () =>
    pageHead({
      title: "Food pantries: run your pantry, take grocery donations | United Under God",
      description: "Help for food pantries: run check-in, inventory, volunteers, and donor pickups on Plenty. And for grocers: Good Samaritan protections, the recipient waiver, the tax deduction, and how pickup works.",
      path: "/pantry", jsonLd: [serviceJsonLd({ name: "Food pantry tools and grocery donations", description: "Food pantries run on Plenty, the food pantry program of United Under God, and grocers donate unsold food to them.", path: "/pantry", audience: "Food pantries and grocery stores", areaServed: "United States" })],
    }),
});

const PROTECTIONS = [
  {
    title: "Federal Good Samaritan protection",
    body: "The Bill Emerson Good Samaritan Food Donation Act says a grocer, restaurant, farmer, or other donor who gives apparently wholesome food in good faith to a nonprofit, for free distribution to people in need, is not subject to civil or criminal liability arising from the nature, age, packaging, or condition of that food — except in cases of gross negligence or intentional misconduct.",
  },
  {
    title: "State shields, too",
    body: "Most states add their own protection. Georgia’s, for example: O.C.G.A. § 51-1-31 says a good-faith donor of canned or perishable food, apparently fit for human consumption, who gives it to a bona fide charitable or nonprofit organization, is not subject to criminal penalty or civil damages arising from the condition of the food — unless an injury is caused by recklessness or intentional misconduct.",
  },
  {
    title: "A recipient waiver, on top",
    body: "Every person who receives food through Plenty signs a waiver before they take goods. That is an extra layer of protection for our donors, in addition to the federal and state statutes. We keep records so the gift, the waiver, and the household can be accounted for.",
  },
  {
    title: "Tracked on Plenty",
    body: "The pantry runs on Plenty. Intake, inventory, and distribution stay in one place. That means we can tell a donor — in numbers, not slogans — how many households ate because of food that would not have sold.",
  },
];

const PANTRY_TOOLS = [
  {
    title: "A public page",
    body: "Your hours, what you have this week, and how to get help, at an address you can share.",
  },
  {
    title: "Check-in at the line",
    body: "Neighbors check in with a QR code. Households and visits are counted for you.",
  },
  {
    title: "Inventory",
    body: "What came in and what went out, in one place.",
  },
  {
    title: "Volunteer shifts",
    body: "Post shifts. Volunteers sign up and sign the waiver.",
  },
  {
    title: "Grocery pickups",
    body: "Stores schedule pickups, and donors get tax receipts.",
  },
  {
    title: "Giving",
    body: "Take gifts by card, Cash App, Venmo, or Zelle.",
  },
];

const STATS = [
  { value: "Cost only", label: "What you deduct if unsold food goes in the dumpster" },
  { value: "Up to 2×", label: "What you may deduct if you donate that same food to Plenty" },
  { value: "They shop", label: "People who felt the kindness spend leftover money in your store" },
];

function PantryPage() {
  return (
    <SiteShell>
      <section className="relative isolate overflow-hidden tone-night bg-ink text-paper">
        <img
          src="/images/pantry.jpg"
          alt="Food pantry shelves being stocked"
          className="absolute inset-0 size-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/70 to-ink/35" />
        <div className="relative mx-auto max-w-6xl px-5 py-24 md:px-8 md:py-32">
          <p className="text-xs font-semibold tracking-[0.18em] text-paper/70 uppercase">
            Food pantries · grocery stores
          </p>
          <h1 className="mt-3 max-w-3xl text-4xl text-paper">
            <span className="block min-w-0 max-w-full">Throw it away, deduct the cost.</span>
            <span className="block min-w-0 max-w-full">Donate it — you may deduct twice as much.</span>
          </h1>
          <p className="mt-5 max-w-2xl text-paper/88">
            Enter a typical week of unsold food and see the difference. Sign
            up once with United Under God, a 501(c)(3) nonprofit, and we
            arrange the pickup with a food pantry on Plenty. You get a tax
            receipt for every donation.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild variant="invert">
              <a href="#calculator">See what you are missing</a>
            </Button>
            <Button asChild variant="outline">
              <Link to="/food-donors">Sign up to donate</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="border-b border-rule bg-cream">
        <div className="mx-auto grid max-w-6xl gap-6 px-5 py-12 md:grid-cols-3 md:px-8">
          {STATS.map((stat) => (
            <article key={stat.label} className="rounded-xl bg-paper px-5 py-6 shadow-[var(--shadow-border)]">
              <p className="font-display text-3xl text-forest">{stat.value}</p>
              <p className="mt-2 text-sm text-muted">{stat.label}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-20">
        <p className="text-xs font-semibold tracking-[0.18em] text-forest uppercase">
          For food pantries
        </p>
        <h2 className="mt-3 max-w-3xl text-3xl">Run your pantry on Plenty.</h2>
        <p className="mt-4 max-w-2xl text-muted">
          Plenty is the food pantry app United Under God built. Any food pantry,
          in any town, can ask for a desk on it.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PANTRY_TOOLS.map((item) => (
            <article key={item.title} className="rounded-xl bg-cream p-5 shadow-[var(--shadow-border)]">
              <h3 className="font-display text-lg">{item.title}</h3>
              <p className="mt-2 text-sm text-muted">{item.body}</p>
            </article>
          ))}
        </div>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button asChild>
            <Link to="/contact">Ask to run your pantry on Plenty</Link>
          </Button>
          <Button asChild variant="secondary">
            <a href={PLENTY_URL} target="_blank" rel="noreferrer">
              See Plenty
            </a>
          </Button>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-10 md:px-8">
        <p className="max-w-2xl text-sm text-muted">
          Neighbors who need food, and people who pack or shop the pantry, sign
          in on{" "}
          <a
            href={PLENTY_URL}
            className="text-forest underline-offset-4 hover:underline"
            target="_blank"
            rel="noreferrer"
          >
            Plenty
          </a>
          , our pantry app. Churches and businesses sign in here for the seal
          and group buying.
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-20">
        <p className="text-xs font-semibold tracking-[0.18em] text-forest uppercase">
          A letter to grocers
        </p>
        <h2 className="mt-3 max-w-3xl text-3xl">
          If you throw it away, you only deduct the cost.
        </h2>
        <div className="mt-8 grid gap-10 md:grid-cols-2">
          <div className="space-y-4 text-muted">
            <p>
              Bread that did not sell by closing. Produce that is still good
              and no longer pretty. Cans with a dent. Dairy a day from the date.
              That food is going somewhere. The dumpster lets you write off what
              you paid — and then charges you to haul it.
            </p>
            <p>
              Donate it to United Under God for a food pantry on Plenty and you may
              deduct the cost plus half the profit you would have received, up
              to twice the cost of the product. Example: you paid $200, would
              have sold it for $600. Trash ≈ $200. Donate ≈ $400. That is twice
              the financial benefit. Ask your accountant about IRC § 170(e)(3).
              This is not tax advice.
            </p>
            <p>
              Then people who appreciate the kindness come back. They spend the
              money they have left — milk, meat, soap, a birthday cake — in your
              store, not someone else’s. That’s why Publix, Kroger, Walmart, and
              Costco already do it.
            </p>
            <p className="text-sm">
              Sign up once here and we handle the pickup. Liability protection
              is explained below. And the food you would have thrown away
              becomes dinner for families near you.
            </p>
          </div>
          <div id="calculator" className="scroll-mt-24">
            <StoreCalculator />
          </div>
        </div>
        <div className="mt-10">
          <ImpactCalculator />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16 md:px-8">
        <DonorBenefits />
      </section>

      <section className="border-y border-rule bg-cream">
        <div className="mx-auto max-w-6xl px-5 py-16 md:px-8">
          <h2 className="text-3xl">If you are wondering about liability</h2>
          <p className="mt-3 max-w-2xl text-muted">
            You should not have to be a lawyer to give bread away. Here is how
            donors are covered — a plain-language summary, not legal advice.
            The statute is the Bill Emerson Good Samaritan Food Donation Act,
            42 U.S.C. § 1791.
          </p>
          <div className="mt-10 grid gap-8 md:grid-cols-2">
            {PROTECTIONS.map((item) => (
              <article key={item.title} className="rounded-xl bg-paper p-6 shadow-[var(--shadow-border)]">
                <h3 className="font-display text-xl">{item.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted">{item.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-12 px-5 py-16 md:grid-cols-2 md:px-8 md:py-20">
        <div>
          <h2 className="text-3xl">What a recipient agrees to</h2>
          <p className="mt-4 text-muted">
            Before anyone takes food, they sign. In plain terms, the waiver
            says they receive the goods as a gift, they accept them as-is, and
            they will not hold the pantry or its donors responsible for ordinary
            issues that can come with donated food. We keep the signed record
            with their visit. That is how we add a layer on top of the Good
            Samaritan Act — so a store manager does not have to wonder.
          </p>
          <div className="mt-6 rounded-xl bg-cream p-5 text-sm text-muted shadow-[var(--shadow-border)]">
            <p className="font-medium text-ink">The gift is free.</p>
            <p className="mt-2">
              Food from this pantry is never sold. Emerson protection applies
              to donations distributed at no cost (or a Good Samaritan reduced
              price that only covers handling). We distribute at zero cost.
            </p>
          </div>
          <p className="mt-6 text-sm text-muted">
            Households who need food, or people who can pack it:{" "}
            <Link to="/give" className="text-forest underline-offset-4 hover:underline">
              give time or goods
            </Link>
            . Churches who want to support the pantry:{" "}
            <Link to="/join" className="text-forest underline-offset-4 hover:underline">
              join us
            </Link>
            .
          </p>
        </div>
        <DonorForm initialKind="food" lockKind />
      </section>

      <section className="border-t border-rule bg-forest px-5 py-14 text-paper">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-2xl text-paper">Ready to put a truck on the dock?</h2>
            <p className="mt-2 max-w-xl text-sm text-paper/75">
              Tell us the store, the contact, and a rough sense of weekly
              surplus. We will follow up with pickup, paperwork, and a way to
              see the meals.
            </p>
          </div>
          <Button asChild variant="invert">
            <Link to="/give">Give in another way</Link>
          </Button>
        </div>
      </section>
    </SiteShell>
  );
}
