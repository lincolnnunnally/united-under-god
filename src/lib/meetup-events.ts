import { createServerFn } from "@tanstack/react-start";

/**
 * Town events that need people, from Commons (the shared event sign-ups block; module catalog
 * "event-signups"). Commons serves every verified town's upcoming public events at
 * /api/public/events; Neighborly reads the same feed. /meetups lists Georgia's under
 * "Volunteer together", each linking to its own Commons sign-up page (no account needed).
 *
 * Commons being slow or down never breaks the page: the list is just empty.
 */

export const COMMONS_EVENTS_URL = "https://commons.unitedundergod.org/api/public/events";

export type TownEvent = {
  id: string;
  title: string;
  summary: string;
  startsAt: string;
  location: string;
  town: string;
  free: boolean;
  url: string;
};

type FeedEvent = {
  id?: unknown;
  title?: unknown;
  summary?: unknown;
  startsAt?: unknown;
  location?: unknown;
  free?: unknown;
  signups?: unknown;
  url?: unknown;
  government?: { name?: unknown };
};

const str = (value: unknown) => (typeof value === "string" ? value : "");

/** The feed's events that take sign-ups, shaped for the page. Pure, so it can be tested. */
export function townEventsFrom(body: unknown, limit = 6): TownEvent[] {
  const events = (body as { events?: FeedEvent[] } | null)?.events;
  if (!Array.isArray(events)) return [];
  return events
    .filter((e) => e && e.signups !== false && str(e.url).startsWith("https://") && str(e.title))
    .slice(0, limit)
    .map((e) => ({
      id: str(e.id),
      title: str(e.title),
      summary: str(e.summary).slice(0, 240),
      startsAt: str(e.startsAt),
      location: str(e.location),
      town: str(e.government?.name),
      free: e.free === true,
      url: str(e.url),
    }));
}

export const readTownEvents = createServerFn({ method: "GET" }).handler(async (): Promise<TownEvent[]> => {
  try {
    const res = await fetch(`${COMMONS_EVENTS_URL}?state=GA&days=60`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return [];
    return townEventsFrom(await res.json());
  } catch {
    return [];
  }
});
