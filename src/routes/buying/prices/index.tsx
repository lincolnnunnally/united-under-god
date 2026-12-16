import { createFileRoute, Link } from "@tanstack/react-router";
import { FeeDisclosure } from "@/components/fee-disclosure";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import { roundedDown } from "@/lib/church-market";
import { readChurchMarketFn } from "@/lib/market-actions";
import { openCallCountsFn } from "@/lib/open-call-actions";
import { catalogControlsFn } from "@/lib/catalog-slot-actions";
import { controlFor, describeStates } from "@/lib/catalog-slots";
import { callItems, openCallCategories } from "@/lib/open-call-catalog";
import { pageHead } from "@/lib/seo";
import { FEES } from "@/lib/vendor-terms";

/**
 * /buying/prices: the open price calls (owner, 2026-12-02). One per catalog,
 * no single winner: every approved vendor's prices are listed and buyers
 * choose. This page is where the vendor email's link lands.
 *
 * Copy rules shared with /buying/sell-to-churches: churches in the directory
 * have not signed up and are not obliged to buy; no promise of sales or leads.
 */
export const Route = createFileRoute("/buying/prices/")({
  loader: async () => {
    const [counts, market, controls] = await Promise.all([
      openCallCountsFn(),
      readChurchMarketFn(),
      catalogControlsFn({ data: {} }),
    ]);
    return { counts: counts.counts, churches: market.market?.total ?? 0, controls };
  },
  component: PriceCallsPage,
  head: () =>
    pageHead({
      title: "Offer your prices to churches and ministries | United Under God",
      description:
        "Suppliers, dealers, and manufacturers: list your best prices in the United Under God buying catalogs for churches, charities, and Christian organizations. No single winner; every approved vendor is listed.",
      path: "/buying/prices",
    }),
});

function PriceCallsPage() {
  const { counts, churches, controls } = Route.useLoaderData();
  const catalogs = openCallCategories();
  const anySupplier = Object.values(controls).some((control) => control.suppliers.length > 0);
  return (
    <SiteShell>
      <section className="border-b border-rule bg-cream">
        <div className="mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-20">
          <nav aria-label="Breadcrumb" className="text-sm text-muted">
            <Link to="/buying" className="underline-offset-4 hover:text-ink hover:underline">
              Group buying
            </Link>
            {" / "}
            <span aria-current="page">Offer your prices</span>
          </nav>
          <p className="mt-6 text-xs font-semibold tracking-[0.18em] text-forest uppercase">
            For suppliers, dealers, and manufacturers
          </p>
          <h1 className="mt-3 max-w-3xl text-4xl">Offer your best prices to churches and ministries</h1>
          <p className="mt-5 max-w-2xl text-muted">
            United Under God keeps buying catalogs for churches, associations, charities, and
            Christian organizations, so they can find what they need and buy it at a fair price
            without running their own bids. Pick a catalog, enter your prices, and we list them.
          </p>
          <ul className="mt-8 grid max-w-3xl gap-4 sm:grid-cols-2">
            <Point title={anySupplier ? "Most catalogs have no single winner" : "There is no single winner"}>
              Every approved vendor’s prices are listed side by side. Buyers choose by price, by
              where you serve, and by who you are: some want the lowest price, some a family-owned or
              local company.
              {anySupplier
                ? " Where we have named one program supplier for an area, the catalog says so below."
                : ""}
            </Point>
            <Point title="Give your best price">
              We invite your competitors to the same catalogs. Buyers see every price, so the best
              offer is the one that stands out.
            </Point>
            <Point title="Seen by the people who buy">
              {churches > 0
                ? `Our church directory lists ${roundedDown(churches)} churches, and the catalogs are open to every church, association, ministry, and person who looks.`
                : "The catalogs are open to every church, association, ministry, and person who looks."}{" "}
              Listing does not promise any sales.
            </Point>
            <Point title={`A ${FEES.rebate.percent}% fee, only when you are paid`}>
              No cost to list. You pay United Under God {FEES.rebate.percent}% of what buyers pay you
              through the program, as set out in the{" "}
              <Link to="/buying/vendor-terms" className="text-forest underline-offset-4 hover:underline">
                Vendor Terms
              </Link>
              .
            </Point>
          </ul>
          <FeeDisclosure className="mt-6" />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16 md:px-8">
        <h2 className="max-w-2xl text-3xl">How it works</h2>
        <ol className="mt-6 grid max-w-3xl gap-3 text-muted">
          <li>
            <span className="font-medium text-ink">1. Pick a catalog below.</span> New to the
            program, you sign up once (about five minutes). Already in, you sign in with an emailed
            link.
          </li>
          <li>
            <span className="font-medium text-ink">2. Enter your prices.</span> Type them item by
            item, or download the catalog as a spreadsheet, fill it in, and upload it. Entering your
            prices is your part: churches search and compare only the prices entered here. A PDF
            price list can sit on your page as a reference, but it is not searched.
          </li>
          <li>
            <span className="font-medium text-ink">3. We review your company once.</span> Then your
            prices are listed, with your story and where you serve. Lower a price any time; a listed
            price holds for its term.
          </li>
        </ol>
      </section>

      <section className="border-t border-rule">
        <div className="mx-auto max-w-6xl px-5 py-16 md:px-8">
          <h2 className="max-w-2xl text-3xl">Catalogs taking prices</h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {catalogs.map((category) => {
              const vendors = counts[category.id] ?? 0;
              const control = controlFor(controls, category.id);
              return (
                <li key={category.id} className="flex flex-col rounded-xl bg-cream p-5 shadow-[var(--shadow-border)]">
                  <h3 className="font-display text-xl">{category.name}</h3>
                  <p className="mt-1 text-sm text-muted">
                    {callItems(category).length} items to price
                    {vendors ? ` · ${vendors} ${vendors === 1 ? "vendor has" : "vendors have"} priced it` : ""}
                  </p>
                  {control.enrollment === "closed" ? (
                    <p className="mt-2 text-sm text-ink" data-enrollment="closed">
                      Not taking new vendors right now.{control.note ? ` ${control.note}` : ""} Vendors
                      already in it can still update their prices.
                    </p>
                  ) : null}
                  {control.suppliers.map((supplier) => (
                    <p key={supplier.id} className="mt-2 text-sm text-muted">
                      Program supplier in {describeStates(supplier.states)}: {supplier.company}.
                    </p>
                  ))}
                  <div className="mt-4 flex flex-wrap gap-3">
                    <Button asChild>
                      <Link to="/buying/prices/$category" params={{ category: category.id }}>
                        Enter your prices
                      </Link>
                    </Button>
                    <Link
                      to="/buying/$category"
                      params={{ category: category.id }}
                      className="inline-flex min-h-11 items-center text-sm text-forest underline-offset-4 hover:underline"
                    >
                      See the catalog
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-8 max-w-2xl text-sm text-muted">
            Insurance, benefits, banking, payroll and tax, and audit go by introduction to licensed
            professionals, not by listed price.{" "}
            <Link to="/buying/vendors" className="text-forest underline-offset-4 hover:underline">
              Sign up as a vendor
            </Link>{" "}
            to be introduced.
          </p>
        </div>
      </section>
    </SiteShell>
  );
}

function Point({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <li className="rounded-xl bg-paper p-5 shadow-[var(--shadow-border)]">
      <h2 className="font-display text-lg">{title}</h2>
      <p className="mt-2 text-sm text-muted">{children}</p>
    </li>
  );
}
