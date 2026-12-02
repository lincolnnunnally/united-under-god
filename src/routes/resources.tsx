import { createFileRoute, Link } from "@tanstack/react-router";
import { AppCard } from "@/components/app-card";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import { PILLARS, SCRIPTURE } from "@/lib/content";
import { AUDIENCES, allResources, resourcesFor } from "@/lib/resources";
import { absoluteUrl, pageHead } from "@/lib/seo";

/**
 * /resources (owner, 2026-12-02): who United Under God is, why it exists, and
 * every resource it offers, listed by who it serves. The buying catalogs lead.
 * Who-it-is-for lives in src/lib/resources.ts; names and blurbs in content.ts.
 */

const DESCRIPTION =
  "Resources from United Under God for churches, associations, ministries, charities, businesses, and families: buying catalogs, ChurchConnect, Plenty, Live On Mission, websites, and more.";

export const Route = createFileRoute("/resources")({
  component: ResourcesPage,
  head: () =>
    pageHead({
      title: "Resources for churches, ministries, and families | United Under God",
      description: DESCRIPTION,
      path: "/resources",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "United Under God resources",
          url: absoluteUrl("/resources"),
          numberOfItems: allResources().length,
          itemListElement: allResources().map((entry, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: entry.name,
            url: absoluteUrl(entry.href),
            description: entry.blurb,
          })),
        },
      ],
    }),
});

function ResourcesPage() {
  const everything = [...allResources()].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <SiteShell>
      <section className="border-b border-rule bg-cream">
        <div className="mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-20">
          <p className="text-xs font-semibold tracking-[0.18em] text-forest uppercase">Resources</p>
          <h1 className="mt-3 max-w-3xl text-4xl">One body, sharing what we have.</h1>
          <p className="mt-5 max-w-2xl text-muted">
            United Under God helps churches, ministries, businesses, and families act as one instead
            of as separate silos. Everything here is a resource for that: tools that take busywork off
            your plate, catalogs that let the smallest church buy like the largest, and simple ways to
            serve the neighbors around you.
          </p>
          <blockquote className="mt-6 max-w-2xl border-l-2 border-forest pl-4 text-ink">
            “{SCRIPTURE.romans.text}”{" "}
            <cite className="text-sm text-muted not-italic">{SCRIPTURE.romans.ref}</cite>
          </blockquote>
          <p className="mt-6 max-w-2xl text-sm text-muted">
            {PILLARS.map((pillar, i) => (
              <span key={pillar.title}>
                {i ? " " : ""}
                <span className="font-medium text-ink">{pillar.title}:</span> {pillar.lead}
              </span>
            ))}{" "}
            <Link to="/" className="text-forest underline-offset-4 hover:underline">
              Why we exist
            </Link>
          </p>
          <nav aria-label="Who are you?" className="mt-10">
            <p className="text-sm font-medium text-ink">Who are you?</p>
            <div className="mt-3 flex flex-wrap gap-3 text-sm">
              {AUDIENCES.map((audience) => (
                <a
                  key={audience.id}
                  href={`#${audience.id}`}
                  className="inline-flex min-h-11 items-center rounded-full bg-paper px-4 shadow-[var(--shadow-border)] hover:shadow-[var(--shadow-border-hover)]"
                >
                  {audience.title.replace(/^For (\w)/, (_, first: string) => first.toUpperCase())}
                </a>
              ))}
            </div>
          </nav>
        </div>
      </section>

      <section className="border-b border-rule">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-14 md:grid-cols-2 md:px-8">
          <div>
            <p className="text-xs font-semibold tracking-[0.18em] text-forest uppercase">Start here</p>
            <h2 className="mt-3 text-3xl">Buying catalogs, open to everyone</h2>
            <p className="mt-4 text-muted">
              Thirty catalogs of what churches and ministries buy, from paper and toner to pest control
              and sound systems. Vendors list their prices side by side; there is no single winner, so
              you choose the lowest price, the nearest supplier, or a family-owned company. Prices
              are open to everyone, and a free account shows how to order.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Button asChild>
                <Link to="/buying">Browse the catalogs</Link>
              </Button>
              <Button asChild variant="secondary">
                <Link to="/buying/need">Get something quoted</Link>
              </Button>
            </div>
          </div>
          <div className="rounded-xl bg-cream p-6 shadow-[var(--shadow-border)]">
            <h3 className="font-display text-xl">Do you supply churches and ministries?</h3>
            <p className="mt-3 text-sm text-muted">
              Dealers, distributors, manufacturers, and local service companies: enter your best
              prices in the catalogs. Every approved vendor is listed.
            </p>
            <Button asChild variant="secondary" className="mt-5">
              <Link to="/buying/prices">Offer your prices</Link>
            </Button>
          </div>
        </div>
      </section>

      {AUDIENCES.map((audience) => (
        <section key={audience.id} id={audience.id} className="mx-auto max-w-6xl scroll-mt-24 px-5 py-12 md:px-8">
          <h2 className="text-2xl">{audience.title}</h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">{audience.lead}</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {resourcesFor(audience.id).map((entry) => (
              <AppCard key={entry.slug} app={entry} />
            ))}
          </div>
        </section>
      ))}

      <section id="all" className="border-t border-rule bg-cream">
        <div className="mx-auto max-w-6xl scroll-mt-24 px-5 py-12 md:px-8">
          <h2 className="text-2xl">Every resource, A to Z</h2>
          <ul className="mt-6 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
            {everything.map((entry) => (
              <li key={entry.slug} id={entry.slug} className="scroll-mt-24">
                {entry.href.startsWith("/") ? (
                  <Link to={entry.href as "/bible"} className="font-medium text-forest underline-offset-4 hover:underline">
                    {entry.name}
                  </Link>
                ) : (
                  <a href={entry.href} target="_blank" rel="noopener" className="font-medium text-forest underline-offset-4 hover:underline">
                    {entry.name}
                  </a>
                )}
                <span className="text-muted"> · {entry.who}</span>
              </li>
            ))}
          </ul>
          <p className="mt-10 text-muted">
            Not sure where to start?{" "}
            <Link to="/" hash="raise-your-hand" className="text-forest underline-offset-4 hover:underline">
              Tell us what you need
            </Link>{" "}
            and we will point you to the right place.
          </p>
        </div>
      </section>
    </SiteShell>
  );
}
