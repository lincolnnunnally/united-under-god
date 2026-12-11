import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CalendarDays, MapPin } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { InquiryDone } from "@/components/inquiry-done";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { uugChoice, uugLead } from "@/components/uug-telemetry";
import { FELLOWSHIP_DAYS, FELLOWSHIP_TIMES, MEETUP_KINDS, type MeetupKind } from "@/lib/fellowship";
import { submitFellowshipInterest } from "@/lib/fellowship-actions";
import { readTownEvents, type TownEvent } from "@/lib/meetup-events";
import { pageHead, serviceJsonLd } from "@/lib/seo";
import { cn } from "@/lib/utils";

/**
 * Meetups (owner, 2026-12-11): equip people for "a loving, compassionate, caring connection,
 * which leads to belonging". Each kind keeps its own name (MEETUP_KINDS). Saying "I'm in" runs on
 * the pastor fellowship engine (src/lib/fellowship.ts): when two people near each other are in,
 * the owner is emailed and sets a place and time on /admin/fellowship. Town events that need
 * volunteers come from Commons (src/lib/meetup-events.ts).
 */

const DESCRIPTION =
  "Meet people near you who share your faith: coffee, serve days, volunteering together, or one-on-one. Small on purpose. A meetup starts when two people near each other say yes.";

export const Route = createFileRoute("/meetups")({
  component: MeetupsPage,
  loader: () => readTownEvents(),
  head: () =>
    pageHead({
      title: "Meetups: connection that leads to belonging | United Under God",
      description: DESCRIPTION,
      path: "/meetups",
      jsonLd: [
        serviceJsonLd({
          name: "United Under God meetups",
          description: DESCRIPTION,
          path: "/meetups",
          serviceType: "Community meetups",
          audience: "Christians, churches, and neighbors",
        }),
      ],
    }),
});

const SELECT =
  "flex min-h-11 w-full rounded-md bg-paper px-3.5 text-base text-ink shadow-[var(--shadow-border)] outline-none md:text-sm";

function MeetupsPage() {
  const townEvents = Route.useLoaderData();
  const [kind, setKind] = useState<MeetupKind>("coffee");

  function choose(next: MeetupKind) {
    setKind(next);
    uugChoice("path", `meetup-${next}`);
    document.getElementById("in")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <SiteShell>
      <section className="relative isolate overflow-hidden tone-night bg-ink text-paper">
        <img
          src="/images/fellowship.jpg"
          alt="People talking together around a table"
          className="absolute inset-0 size-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-ink/55" />
        <div className="relative mx-auto max-w-6xl px-5 py-20 md:px-8 md:py-28">
          <p className="text-xs font-semibold tracking-[0.18em] text-paper/70 uppercase">Meetups</p>
          <h1 className="mt-3 max-w-3xl text-4xl text-paper md:text-5xl">
            Connection that leads to belonging.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-paper/88">
            One of our greatest needs is a loving, caring connection with other people. Meet people near
            you, find what you have in common, and build friendships that last. Small on purpose: a
            meetup starts when two people near each other say yes.
          </p>
          <Button asChild variant="invert" className="mt-8">
            <a href="#kinds">Find a meetup</a>
          </Button>
        </div>
      </section>

      <section id="kinds" className="scroll-mt-24 border-b border-rule">
        <div className="mx-auto max-w-6xl px-5 py-14 md:px-8 md:py-20">
          <h2 className="text-3xl">Ways to meet</h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MEETUP_KINDS.map((item) => (
              <li key={item.id}>
                <article className="flex h-full flex-col rounded-xl bg-cream p-5 shadow-[var(--shadow-border)] sm:p-6">
                  <p className="text-xs font-semibold tracking-[0.12em] text-subtle uppercase">For {item.who.toLowerCase()}</p>
                  <h3 className="mt-2 font-display text-xl text-heading">{item.name}</h3>
                  <p className="mt-2 flex-1 text-sm text-muted">{item.line}</p>
                  {item.id === "pastor-coffee" ? (
                    <Link
                      to="/fellowship"
                      onClick={() => uugChoice("path", "meetup-pastor-coffee")}
                      className="group mt-4 inline-flex items-center gap-2 text-sm font-medium text-forest"
                    >
                      Pastors, count me in
                      <ArrowRight className="size-4 transition-transform duration-[var(--motion-quick)] group-hover:translate-x-0.5" />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => choose(item.id)}
                      className="group mt-4 inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium text-forest"
                    >
                      I’m in
                      <ArrowRight className="size-4 transition-transform duration-[var(--motion-quick)] group-hover:translate-x-0.5" />
                    </button>
                  )}
                </article>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-12 px-5 py-16 md:grid-cols-2 md:px-8 md:py-20">
        <div className="space-y-8">
          <article>
            <h2 className="text-2xl">How it works</h2>
            <ol className="mt-4 space-y-3 text-muted">
              <li>
                <span className="font-medium text-ink">1. Pick a meetup and tell us where you are.</span> A
                ZIP code is enough, plus the day and time that usually work.
              </li>
              <li>
                <span className="font-medium text-ink">2. When someone near you says yes too,</span> a real
                person picks a place and a time that suit you both.
              </li>
              <li>
                <span className="font-medium text-ink">3. You get an email with the place and time.</span>{" "}
                Come as you are. Nothing to prepare, and no one is selling anything.
              </li>
            </ol>
          </article>
          <article>
            <h2 className="text-2xl">Why we ask what you enjoy</h2>
            <p className="mt-3 text-muted">
              Friendships start with something in common. One line about what you enjoy, or want to talk
              about, helps us put you with people you will click with.
            </p>
          </article>
        </div>
        <div id="in" className="scroll-mt-24">
          <MeetupForm kind={kind} onKind={setKind} />
        </div>
      </section>

      <TownEvents events={townEvents} />
    </SiteShell>
  );
}

function MeetupForm({ kind, onKind }: { kind: MeetupKind; onKind: (kind: MeetupKind) => void }) {
  const [done, setDone] = useState<{ area: string; name: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const choices = MEETUP_KINDS.filter((item) => item.id !== "pastor-coffee");
  // Choosing another meetup after a sign-up opens a fresh form for it.
  useEffect(() => {
    setDone(null);
    setError("");
  }, [kind]);
  const chosen = MEETUP_KINDS.find((item) => item.id === kind) ?? choices[0];

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    setBusy(true);
    setError("");
    try {
      const result = await submitFellowshipInterest({
        data: {
          kind,
          about: value("about"),
          name: value("name"),
          church: value("church"),
          email: value("email"),
          phone: value("phone"),
          city: value("city"),
          state: value("state"),
          zip: value("zip"),
          preferredDay: value("preferredDay"),
          preferredTime: value("preferredTime"),
          hp: value("website"),
        },
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // A filled honeypot is answered ok with no area; it is not a sign-up.
      if (result.areaLabel) uugLead(`meetup-${kind}`);
      setDone({ area: result.areaLabel.replace(/ \([^)]*\)$/, ""), name: chosen.name });
    } catch {
      setError("We could not take that in. Email lincoln@unitedundergod.org and we will add you.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <InquiryDone saved emailed={false}>
        <h3 className="mt-5 font-display text-2xl">You’re in. Thank you.</h3>
        <p className="mt-3 max-w-prose text-muted">
          {done.area ? `We have you for ${done.name} near ${done.area}. ` : ""}When someone near you says yes
          too, we will email you a place and a time.
        </p>
      </InquiryDone>
    );
  }

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      className="relative rounded-xl bg-cream p-5 shadow-[var(--shadow-border)] sm:p-7"
    >
      <p className="text-xs font-semibold tracking-[0.16em] text-forest uppercase">Count me in</p>
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        className="absolute -left-[9999px] h-px w-px opacity-0"
        aria-hidden="true"
      />
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field id="meetup-kind" label="Meetup" className="sm:col-span-2">
          <select
            id="meetup-kind"
            name="kind"
            className={SELECT}
            value={kind}
            onChange={(event) => onKind(event.target.value as MeetupKind)}
          >
            {choices.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Field>
        <p className="-mt-2 text-sm text-muted sm:col-span-2">{chosen.line}</p>
        <Field id="meetup-name" label="Your name">
          <Input id="meetup-name" name="name" autoComplete="name" required />
        </Field>
        <Field id="meetup-church" label="Church (optional)">
          <Input id="meetup-church" name="church" autoComplete="organization" />
        </Field>
        <Field id="meetup-email" label="Email">
          <Input id="meetup-email" name="email" type="email" autoComplete="email" required />
        </Field>
        <Field id="meetup-phone" label="Phone (optional)">
          <Input id="meetup-phone" name="phone" type="tel" autoComplete="tel" />
        </Field>
        <Field id="meetup-city" label="City">
          <Input id="meetup-city" name="city" autoComplete="address-level2" />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field id="meetup-state" label="State">
            <Input id="meetup-state" name="state" autoComplete="address-level1" />
          </Field>
          <Field id="meetup-zip" label="ZIP">
            <Input id="meetup-zip" name="zip" autoComplete="postal-code" inputMode="numeric" />
          </Field>
        </div>
        <Field id="meetup-day" label="Day that usually works">
          <select id="meetup-day" name="preferredDay" className={SELECT} defaultValue="">
            <option value="">Choose one</option>
            {FELLOWSHIP_DAYS.map((day) => (
              <option key={day} value={day}>
                {day}
              </option>
            ))}
          </select>
        </Field>
        <Field id="meetup-time" label="Time that usually works">
          <select id="meetup-time" name="preferredTime" className={SELECT} defaultValue="">
            <option value="">Choose one</option>
            {FELLOWSHIP_TIMES.map((time) => (
              <option key={time} value={time}>
                {time}
              </option>
            ))}
          </select>
        </Field>
        <Field id="meetup-about" label="What do you enjoy, or want to talk about? (optional)" className="sm:col-span-2">
          <Input
            id="meetup-about"
            name="about"
            maxLength={300}
            placeholder="Fishing, raising teenagers, the book of Acts…"
          />
        </Field>
      </div>
      <p className="mt-4 text-xs text-subtle">A ZIP code, or a city and state, is enough to find people near you.</p>
      {error ? (
        <p className="mt-4 text-sm text-ink" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" className="mt-6" disabled={busy}>
        {busy ? "Sending…" : "Count me in"}
      </Button>
    </form>
  );
}

function TownEvents({ events }: { events: TownEvent[] }) {
  return (
    <section className="border-t border-rule bg-cream">
      <div className="mx-auto max-w-6xl px-5 py-14 md:px-8 md:py-16">
        <p className="text-xs font-semibold tracking-[0.18em] text-forest uppercase">Volunteer together</p>
        <h2 className="mt-3 text-3xl">Town events that need people</h2>
        {events.length ? (
          <>
            <p className="mt-4 max-w-2xl text-muted">
              Go with a friend, or say you’re in above and we will find people to go with you. Each one
              signs you up on the town’s own page, with no account.
            </p>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {events.map((event) => (
                <li key={event.id}>
                  <a
                    href={event.url}
                    onClick={() => uugChoice("offer", `town-event-${event.id}`)}
                    className="group flex h-full flex-col rounded-xl bg-paper p-5 shadow-[var(--shadow-border)] transition-[box-shadow] duration-[var(--motion-quick)] hover:shadow-[var(--shadow-border-hover)]"
                  >
                    <span className="font-display text-lg text-heading">{event.title}</span>
                    <span className="mt-2 inline-flex items-center gap-2 text-sm text-muted">
                      <CalendarDays className="size-4" aria-hidden="true" />
                      {whenText(event.startsAt)}
                    </span>
                    {event.location || event.town ? (
                      <span className="mt-1 inline-flex items-center gap-2 text-sm text-muted">
                        <MapPin className="size-4" aria-hidden="true" />
                        {[event.location, event.town].filter(Boolean).join(" · ")}
                      </span>
                    ) : null}
                    <span className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-forest">
                      Sign up
                      <ArrowRight className="size-4 transition-transform duration-[var(--motion-quick)] group-hover:translate-x-0.5" />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-4 max-w-2xl text-muted">
            No town events are posted near you yet. Choose “Volunteer together” above, and we will gather a
            group for the next festival, church event, or pantry day near you.
          </p>
        )}
      </div>
    </section>
  );
}

function whenText(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
  });
}

function Field({
  id,
  label,
  className,
  children,
}: {
  id: string;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
