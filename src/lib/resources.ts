import { APPS, type AppEntry } from "./content.ts";

/**
 * /resources (owner, 2026-12-02): "United under God is a resource for
 * Christians to act unitedly. The apps we have created, including Church
 * Connect, are all resources of United under God and I would like them listed
 * as such ... categorized and displayed so that a church or Christian
 * organization or whoever that comes across our site can understand who we are,
 * why we exist, and how we benefit them."
 *
 * Every resource is an APPS entry (content.ts, one source for names and blurbs)
 * or one of the site's own pages below. This file only says who each is for.
 *
 * Imported by node's test runner: relative imports, no framework code.
 */

export type AudienceId = "church" | "association" | "ministry" | "business" | "person" | "community";

export type Audience = { id: AudienceId; title: string; lead: string };

export const AUDIENCES: readonly Audience[] = [
  {
    id: "church",
    title: "For churches",
    lead: "Run the church with less busywork, pay less for what you buy, and serve your town together.",
  },
  {
    id: "association",
    title: "For associations and church networks",
    lead: "Help every church in your network with the same tools and the same buying catalogs.",
  },
  {
    id: "ministry",
    title: "For ministries, charities, and nonprofits",
    lead: "Feed people, move donated goods, and get supplies quoted without running your own bids.",
  },
  {
    id: "business",
    title: "For businesses and suppliers",
    lead: "Offer your prices to churches and ministries, and get practical tools for your own shop.",
  },
  {
    id: "person",
    title: "For individuals and families",
    lead: "Friendship, faith, family, and a real way to help a neighbor this week.",
  },
  {
    id: "community",
    title: "For towns and neighborhoods",
    lead: "Neighbors helping neighbors, and local government that keeps residents informed.",
  },
] as const;

/** The site's own resources that are pages here rather than separate apps. */
export const SITE_RESOURCES: readonly AppEntry[] = [
  {
    slug: "buying-catalogs",
    name: "Buying catalogs",
    href: "/buying",
    who: "Churches, associations, ministries, charities, and Christian-owned businesses.",
    blurb:
      "Thirty catalogs, from paper and toner to pest control and insurance. Vendors list their prices side by side, so you compare and buy from the one you choose: the lowest price, the nearest, or a family-owned company.",
  },
  {
    slug: "post-a-need",
    name: "Post a need",
    href: "/buying/need",
    who: "Any church, ministry, or Christian-owned business.",
    blurb: "Tell us what you need quoted. Suppliers compete for it and never see who you are. You choose a quote, or none.",
  },
  {
    slug: "offer-your-prices",
    name: "Offer your prices",
    href: "/buying/prices",
    who: "Suppliers, dealers, and manufacturers that serve churches and ministries.",
    blurb: "List your best prices in the buying catalogs. There is no single winner: every approved vendor is listed.",
  },
  {
    slug: "member-church",
    name: "Member churches",
    href: "/membership",
    who: "Churches.",
    blurb: "Free. A church website on a unitedundergod.org address, pastor fellowship, and help when a vendor falls short.",
  },
  {
    slug: "surplus-food",
    name: "Donate surplus food",
    href: "/food-donors",
    who: "Grocers, restaurants, and farms.",
    blurb: "Turn unsold food into groceries for neighbors. Sign up once and we pick it up.",
  },
] as const;

/** Who each resource is for. A resource may serve several audiences; the first is where it is featured. */
export const RESOURCE_AUDIENCES: Record<string, readonly AudienceId[]> = {
  "buying-catalogs": ["church", "association", "ministry", "business"],
  "post-a-need": ["church", "ministry", "business"],
  "offer-your-prices": ["business"],
  "member-church": ["church", "association"],
  "surplus-food": ["business", "community"],
  churchconnect: ["church", "association"],
  plenty: ["ministry", "community", "church"],
  "pastors-circle": ["church", "association"],
  outreach: ["church", "association"],
  "church-sound-video": ["church"],
  neighborly: ["community", "person", "church"],
  pulse: ["association", "ministry", "church"],
  easypeazy: ["church", "ministry", "business"],
  "ai-website-design": ["business", "ministry"],
  "group-buying": [],
  "toner-management": ["business", "church"],
  "toner-connect": ["church", "ministry", "business"],
  operate: ["ministry", "business"],
  porchlight: ["person", "community"],
  "laser-engrave-market": ["business", "person"],
  partnerly: ["business", "community"],
  remembered: ["business"],
  ideas: ["person"],
  "app-engine": ["ministry", "business", "church"],
  commons: ["community"],
  "live-on-mission": ["person", "church", "ministry", "community"],
  "spark-of-hope": ["person"],
  "kindred-connections": ["person"],
  "aligned-souls": ["person"],
  "kids-need-dads": ["person", "ministry"],
  "childfirst-solutions": ["person"],
  "best-life": ["person"],
  "speak-to-me": ["person"],
  "understanding-the-bible": ["person", "church"],
  presence: ["person"],
  immerse: ["person"],
  "barefoot-coalition": ["person"],
  dreamstand: ["person"],
  sandlot: ["person"],
  rally: ["person"],
};

/** Every resource once: the site's own pages first, then the apps (group buying is the catalogs, listed once). */
export function allResources(): AppEntry[] {
  const apps = [...APPS.church, ...APPS.practical, ...APPS.hope].filter((app) => app.slug !== "group-buying");
  return [...SITE_RESOURCES, ...apps];
}

export function resourcesFor(audience: AudienceId): AppEntry[] {
  return allResources().filter((entry) => (RESOURCE_AUDIENCES[entry.slug] ?? []).includes(audience));
}

/** Resources nobody is listed for: kept at zero by a test, so a new app is never left off the page. */
export function unplacedResources(): string[] {
  return allResources()
    .filter((entry) => (RESOURCE_AUDIENCES[entry.slug] ?? []).length === 0)
    .map((entry) => entry.slug);
}
