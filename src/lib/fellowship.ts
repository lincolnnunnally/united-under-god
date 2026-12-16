/**
 * Meetups: people near each other say "I'm in", and when enough in one area are in, the owner is
 * emailed, picks a place and a time on the desk, and emails the group. Pure helpers plus the store
 * (migrations/0011, 0022).
 *
 * It began as pastor fellowship (a weekly pastor coffee). Owner (2026-12-11): United Under God
 * equips people for "a loving, compassionate, caring connection, which leads to belonging", so
 * the same engine now runs every kind of meetup, each under its own name. "Sometimes the best
 * meetings are with the fewest people, even one on one": a group starts at two.
 */
import type { Sql } from "./db.ts";

export const FELLOWSHIP_LEAD =
  "Pastors often lead alone. When enough pastors near you are in, we start a weekly coffee meetup.";

export const DEFAULT_FELLOWSHIP_THRESHOLD = 2;

/** "Meetups" is the umbrella; each kind keeps its own name. pastor-coffee is the original. */
export const MEETUP_KINDS = [
  {
    id: "pastor-coffee",
    name: "Pastor coffee",
    who: "Pastors",
    line: "A standing coffee with the pastors near you. No agenda, no program. Pastors often lead alone.",
  },
  {
    id: "coffee",
    name: "Coffee & connect",
    who: "Anyone",
    line: "Coffee with a few people near you, to talk, listen, and get to know each other.",
  },
  {
    id: "serve",
    name: "Serve day",
    who: "Anyone",
    line: "A few hours working side by side for your town: a cleanup, a repair, a meal for a neighbor.",
  },
  {
    id: "volunteer",
    name: "Volunteer together",
    who: "Anyone",
    line: "Go as a group to help at a festival, a church event, or the food pantry.",
  },
  {
    id: "one-on-one",
    name: "One-on-one",
    who: "Anyone",
    line: "Meet one person near you for coffee or a walk. Sometimes the best meeting is two people.",
  },
] as const;

export type MeetupKind = (typeof MEETUP_KINDS)[number]["id"];

export function meetupKind(id: unknown) {
  return MEETUP_KINDS.find((kind) => kind.id === id) ?? MEETUP_KINDS[0];
}

/**
 * Areas are kept per kind. Pastor coffee keeps the plain area key it always had (ZIP3 or city);
 * any other kind is "<kind>|<area key>", so the same town can have a coffee group and a serve day.
 */
export function meetupAreaFor(kind: MeetupKind, area: { key: string; label: string }) {
  if (kind === "pastor-coffee") return area;
  return { key: `${kind}|${area.key}`, label: `${area.label} (${meetupKind(kind).name})` };
}

export function kindOfAreaKey(areaKey: string): MeetupKind {
  const prefix = areaKey.includes("|") ? areaKey.split("|")[0] : "pastor-coffee";
  return meetupKind(prefix).id;
}

export const FELLOWSHIP_DAYS = [
  "Any day",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const FELLOWSHIP_TIMES = [
  "Any time",
  "Early morning (before 8)",
  "Morning (8–11)",
  "Lunch (11–1)",
  "Afternoon (1–4)",
  "Evening (after 4)",
] as const;

/** FELLOWSHIP_THRESHOLD in the environment, else 5. Never below 2. */
export function fellowshipThreshold(env: { FELLOWSHIP_THRESHOLD?: string } = process.env): number {
  const n = Number.parseInt(env.FELLOWSHIP_THRESHOLD ?? "", 10);
  return Number.isFinite(n) && n >= 2 ? n : DEFAULT_FELLOWSHIP_THRESHOLD;
}

const slug = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-");

/**
 * The area a pastor is grouped in. A ZIP groups by its first three digits
 * (a ZIP3 covers a town and its neighbors); without one, by city and state.
 */
export function areaFor(input: { city: string; state: string; zip: string }):
  | { key: string; label: string }
  | null {
  const zip = (input.zip ?? "").replace(/\D/g, "");
  if (zip.length >= 5) {
    const zip3 = zip.slice(0, 3);
    return { key: `zip3:${zip3}`, label: `ZIP ${zip3}xx` };
  }
  const city = (input.city ?? "").trim();
  const state = (input.state ?? "").trim().toUpperCase();
  if (!city || !state) return null;
  const cityLabel = city.replace(/\b\w/g, (c) => c.toUpperCase());
  return { key: `city:${slug(city)}-${slug(state)}`, label: `${cityLabel}, ${state}` };
}

export type FellowshipInput = {
  /** Which meetup; blank is pastor coffee (the /fellowship form). */
  kind?: string;
  /** "What do you enjoy, or want to talk about?" so people with something in common can meet. */
  about?: string;
  name: string;
  church: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  zip: string;
  preferredDay: string;
  preferredTime: string;
};

export type FellowshipPastor = FellowshipInput & {
  id: string;
  areaKey: string;
  areaLabel: string;
  isMember: boolean;
  createdAt: string;
};

export type FellowshipArea = {
  key: string;
  label: string;
  kind: MeetupKind;
  count: number;
  members: number;
  status: "gathering" | "started";
  meetingPlace: string;
  meetingTime: string;
  notifiedAt: string;
  startedAt: string;
  emailedAt: string;
  ready: boolean;
  pastors: FellowshipPastor[];
};

export function cleanFellowshipInput(input: FellowshipInput):
  | (FellowshipInput & { area: { key: string; label: string } })
  | { error: string } {
  const clip = (value: string, max = 200) => (value ?? "").trim().slice(0, max);
  const out = {
    name: clip(input.name),
    church: clip(input.church),
    email: clip(input.email).toLowerCase(),
    phone: clip(input.phone, 40),
    city: clip(input.city, 100),
    state: clip(input.state, 40).toUpperCase(),
    zip: clip(input.zip, 10),
    preferredDay: clip(input.preferredDay, 40),
    preferredTime: clip(input.preferredTime, 40),
    kind: meetupKind(input.kind || "pastor-coffee").id as MeetupKind,
    about: clip(input.about ?? "", 300),
  };
  if (input.kind && !MEETUP_KINDS.some((kind) => kind.id === input.kind)) {
    return { error: "Choose a kind of meetup." };
  }
  if (!out.name) return { error: "Please give your name." };
  if (!out.email.includes("@") && !out.phone) return { error: "An email or phone lets us reach you." };
  const place = areaFor(out);
  if (!place) return { error: "Please give a ZIP code, or your city and state." };
  return { ...out, area: meetupAreaFor(out.kind, place) };
}

const text = (value: unknown) => (value == null ? "" : String(value));
const iso = (value: unknown) =>
  value instanceof Date ? value.toISOString() : value == null ? "" : String(value);
const bool = (value: unknown) => value === true || value === "t" || value === "true";

function mapPastor(row: Record<string, unknown>): FellowshipPastor {
  return {
    id: text(row.id),
    name: text(row.name),
    church: text(row.church),
    email: text(row.email),
    phone: text(row.phone),
    city: text(row.city),
    state: text(row.state),
    zip: text(row.zip),
    preferredDay: text(row.preferred_day),
    preferredTime: text(row.preferred_time),
    kind: text(row.kind) || "pastor-coffee",
    about: text(row.about),
    areaKey: text(row.area_key),
    areaLabel: text(row.area_label),
    isMember: bool(row.is_member),
    createdAt: iso(row.created_at),
  };
}

/** One person counts once per area, by email (or phone when there is no email). */
async function areaCount(sql: Sql, areaKey: string): Promise<number> {
  const rows = await sql<{ n: number }>`
    select count(distinct coalesce(nullif(email, ''), phone))::int as n
    from uug_fellowship_interest where area_key = ${areaKey}
  `;
  return Number(rows[0]?.n ?? 0);
}

export type ThresholdNotice = { subject: string; text: string };
export type NotifyOwner = (notice: ThresholdNotice) => Promise<unknown>;

/** One entry per person (by email, else phone); a later sign-up replaces an earlier one. */
export function uniquePastors(pastors: FellowshipPastor[]): FellowshipPastor[] {
  const byPerson = new Map<string, FellowshipPastor>();
  for (const p of pastors) byPerson.set(p.email || p.phone || p.id, p);
  return [...byPerson.values()];
}

export function thresholdNotice(
  area: { label: string; key?: string },
  all: FellowshipPastor[],
): ThresholdNotice {
  const pastors = uniquePastors(all);
  const kind = meetupKind(area.key ? kindOfAreaKey(area.key) : "pastor-coffee");
  const lines = pastors.map(
    (p) =>
      `- ${p.name}${p.church ? `, ${p.church}` : ""} · ${[p.email, p.phone].filter(Boolean).join(" · ")}` +
      ` · prefers ${p.preferredDay || "any day"}, ${p.preferredTime || "any time"}` +
      (p.about ? `\n  Enjoys: ${p.about}` : ""),
  );
  const pastorCoffee = kind.id === "pastor-coffee";
  return {
    subject: pastorCoffee
      ? `Pastor fellowship: ${pastors.length} pastors near ${area.label} are in`
      : `${kind.name}: ${pastors.length} people near ${area.label} are in`,
    text: [
      pastorCoffee
        ? `${pastors.length} pastors near ${area.label} want a weekly coffee meetup.`
        : `${pastors.length} people near ${area.label} want to meet: ${kind.line}`,
      "",
      ...lines,
      "",
      "Pick a place and a time, mark the group started on the desk, and email them:",
      "https://www.unitedundergod.org/admin/fellowship",
    ].join("\n"),
  };
}

/**
 * Save a pastor's interest. When the area first reaches the threshold, the
 * owner is emailed once: notified_at is claimed with a single conditional
 * update, so two sign-ups at the same moment still send one email.
 */
/**
 * A one-on-one is two people, so each one-on-one area is split into pairs: "<area>#1", "<area>#2",
 * and so on. A person joins the first pair in the area that has one person and has not started;
 * someone already in a pair keeps it; otherwise a new pair opens. Every other meetup keeps one
 * group per area.
 */
export async function pairFor(sql: Sql, area: { key: string; label: string }, person: { email: string; phone: string }) {
  const rows = await sql<{ area_key: string; people: string[] }>`
    select i.area_key, array_agg(distinct coalesce(nullif(i.email, ''), i.phone)) as people
    from uug_fellowship_interest i
    left join uug_fellowship_areas a on a.area_key = i.area_key
    where i.area_key like ${`${area.key}#%`} and coalesce(a.status, 'gathering') <> 'started'
    group by i.area_key
  `;
  const me = person.email || person.phone;
  const pairs = rows
    .map((row) => ({ key: row.area_key, people: (row.people ?? []).filter(Boolean), n: Number(row.area_key.split("#").pop()) || 0 }))
    .sort((a, b) => a.n - b.n);
  const mine = pairs.find((pair) => pair.people.includes(me));
  const open = mine ?? pairs.find((pair) => pair.people.length < 2);
  const all = await sql<{ n: number }>`
    select count(distinct area_key)::int as n from uug_fellowship_interest where area_key like ${`${area.key}#%`}
  `;
  const n = open ? open.n : Number(all[0]?.n ?? 0) + 1;
  return {
    key: `${area.key}#${n}`,
    label: area.label.replace(/\)$/, ` #${n})`),
  };
}

export async function addFellowshipInterest(
  sql: Sql,
  input: FellowshipInput & { area: { key: string; label: string } },
  opts: { userId: string | null; isMember: boolean; threshold: number; notifyOwner: NotifyOwner },
): Promise<{ id: string; areaKey: string; count: number; notified: boolean }> {
  if (input.kind === "one-on-one") {
    input = { ...input, area: await pairFor(sql, input.area, input) };
  }
  const id = crypto.randomUUID();
  await sql`
    insert into uug_fellowship_interest (
      id, user_id, name, church, email, phone, city, state, zip,
      area_key, area_label, preferred_day, preferred_time, is_member, kind, about
    ) values (
      ${id}, ${opts.userId}, ${input.name}, ${input.church}, ${input.email}, ${input.phone},
      ${input.city}, ${input.state}, ${input.zip}, ${input.area.key}, ${input.area.label},
      ${input.preferredDay}, ${input.preferredTime}, ${opts.isMember},
      ${input.kind || "pastor-coffee"}, ${input.about ?? ""}
    )
  `;
  await sql`
    insert into uug_fellowship_areas (area_key, label) values (${input.area.key}, ${input.area.label})
    on conflict (area_key) do nothing
  `;
  const count = await areaCount(sql, input.area.key);
  let notified = false;
  if (count >= opts.threshold) {
    const claimed = await sql`
      update uug_fellowship_areas set notified_at = now(), updated_at = now()
      where area_key = ${input.area.key} and notified_at is null
      returning area_key
    `;
    if (claimed.length) {
      const pastors = await listAreaPastors(sql, input.area.key);
      try {
        await opts.notifyOwner(thresholdNotice({ label: input.area.label, key: input.area.key }, pastors));
        notified = true;
      } catch {
        // The claim stays: the desk shows the area as ready either way.
        console.error(`[fellowship] threshold email failed area=${input.area.key}`);
      }
    }
  }
  return { id, areaKey: input.area.key, count, notified };
}

export async function listAreaPastors(sql: Sql, areaKey: string): Promise<FellowshipPastor[]> {
  const rows = await sql`
    select * from uug_fellowship_interest where area_key = ${areaKey} order by created_at asc
  `;
  return rows.map(mapPastor);
}

/** The desk view: every area with its pastors, the readiest first. */
export async function listFellowshipAreas(sql: Sql, threshold: number): Promise<FellowshipArea[]> {
  const areas = await sql`select * from uug_fellowship_areas`;
  const pastors = (await sql`select * from uug_fellowship_interest order by created_at asc`).map(mapPastor);
  const out = areas.map((row): FellowshipArea => {
    const key = text(row.area_key);
    const mine = pastors.filter((p) => p.areaKey === key);
    const people = new Set(mine.map((p) => p.email || p.phone));
    return {
      key,
      label: text(row.label),
      kind: kindOfAreaKey(key),
      count: people.size,
      members: uniquePastors(mine).filter((p) => p.isMember).length,
      status: text(row.status) === "started" ? "started" : "gathering",
      meetingPlace: text(row.meeting_place),
      meetingTime: text(row.meeting_time),
      notifiedAt: iso(row.notified_at),
      startedAt: iso(row.started_at),
      emailedAt: iso(row.emailed_at),
      ready: people.size >= threshold,
      pastors: uniquePastors(mine),
    };
  });
  return out.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export async function markAreaStarted(
  sql: Sql,
  areaKey: string,
  meeting: { place: string; time: string },
): Promise<boolean> {
  const place = meeting.place.trim().slice(0, 300);
  const time = meeting.time.trim().slice(0, 200);
  if (!place || !time) return false;
  const rows = await sql`
    update uug_fellowship_areas set
      status = 'started', meeting_place = ${place}, meeting_time = ${time},
      started_at = coalesce(started_at, now()), updated_at = now()
    where area_key = ${areaKey}
    returning area_key
  `;
  return rows.length > 0;
}

export function meetupEmail(
  area: { label: string; meetingPlace: string; meetingTime: string; key?: string },
  note: string,
) {
  const kind = meetupKind(area.key ? kindOfAreaKey(area.key) : "pastor-coffee");
  if (kind.id === "pastor-coffee") {
    return {
      subject: `Pastor coffee near ${area.label}: ${area.meetingTime}`,
      text: [
        "Pastor,",
        "",
        `Enough pastors near ${area.label} said yes, so the weekly coffee is starting.`,
        "",
        `Where: ${area.meetingPlace}`,
        `When: ${area.meetingTime}`,
        ...(note.trim() ? ["", note.trim()] : []),
        "",
        "No agenda to prepare. Come as you are, and bring a pastor friend if you like.",
        "Reply to this email if the time does not work and we will hear it.",
        "",
        "United Under God",
        "https://www.unitedundergod.org/fellowship",
      ].join("\n"),
    };
  }
  const place = area.label.replace(/ \([^)]*\)$/, "");
  return {
    subject: `${kind.name} near ${place}: ${area.meetingTime}`,
    text: [
      "Hello,",
      "",
      kind.id === "one-on-one"
        ? `Someone near ${place} also said yes to meeting one-on-one, so we set a time for the two of you.`
        : `Enough people near ${place} said yes, so the ${kind.name.toLowerCase()} is on.`,
      "",
      `Where: ${area.meetingPlace}`,
      `When: ${area.meetingTime}`,
      ...(note.trim() ? ["", note.trim()] : []),
      "",
      "Come as you are. Nothing to prepare, and no one is selling anything.",
      "Reply to this email if the time does not work and we will hear it.",
      "",
      "United Under God",
      "https://www.unitedundergod.org/meetups",
    ].join("\n"),
  };
}

export async function markAreaEmailed(sql: Sql, areaKey: string) {
  await sql`update uug_fellowship_areas set emailed_at = now(), updated_at = now() where area_key = ${areaKey}`;
}
