export const DESK_KINDS = [
  { id: "seal", label: "Seal" },
  { id: "time", label: "Volunteers" },
  { id: "food", label: "Food / grocery" },
  { id: "goods-furniture", label: "Furniture" },
  { id: "goods-clothes", label: "Clothes" },
  { id: "goods-household", label: "Household goods" },
  { id: "buying", label: "United buying" },
  { id: "org", label: "Goods ministry" },
  { id: "mission", label: "Live on Mission" },
  { id: "av", label: "Church sound & video" },
  { id: "member", label: "Member churches" },
  { id: "contact", label: "Contact us" },
] as const;

export type DeskKind = (typeof DESK_KINDS)[number]["id"];

export const STAFF_ROLES = [
  { id: "super", label: "Super admin" },
  { id: "manager", label: "Manager" },
  { id: "hand", label: "Volunteer / hand" },
] as const;

export const NOTIFY_ROLES = [
  { id: "always", label: "Every inquiry" },
  { id: "manager", label: "Manager for this kind" },
  { id: "pickup", label: "Pickup crew for this kind" },
] as const;

export const INQUIRY_STATUSES = [
  { id: "new", label: "New" },
  { id: "assigned", label: "Assigned" },
  { id: "scheduled", label: "Scheduled" },
  { id: "done", label: "Done — showed up" },
  { id: "no_show", label: "Did not show" },
  { id: "spam", label: "Spam (no one emailed)" },
] as const;

// Owner (2026-10-30): lincoln@unitedundergod.org is the admin; the Gmail
// account is an ordinary member account. Staff rows (the staff table) still
// grant the desk to anyone else added there.
export const SUPER_EMAILS = ["lincoln@unitedundergod.org"];

/** Owner inbox. A literal address, never an environment variable. */
export const OWNER_EMAIL = "lincoln@unitedundergod.org";

export const INQUIRY_FOLLOWUP = "We received it and will follow up.";

export const INQUIRY_UNREACHABLE =
  "We could not take that in. Email lincoln@unitedundergod.org or call, and we will take it from there.";

export const DESK_URL = "https://unitedundergod.org/admin";

export type InquiryInput = {
  intent: string;
  name: string;
  email: string;
  phone: string;
  organization: string;
  orgType: string;
  city: string;
  address: string;
  message: string;
  poundsPerWeek: string;
  pickupDay: string;
  pickupWindow: string;
  destination: string;
  categories: string;
  vehicle: string;
  helpers: string;
  hp: string;
};

const PICKUP_KINDS = new Set([
  "food",
  "goods-furniture",
  "goods-clothes",
  "goods-household",
]);

export function isPickupKind(kind: string) {
  return PICKUP_KINDS.has(kind);
}

export function kindLabel(id: string) {
  return DESK_KINDS.find((k) => k.id === id)?.label ?? id;
}

export function kindsFromSubmission(intent: string, categories: string): DeskKind[] {
  if (intent === "food" || intent === "grocery") return ["food"];
  if (intent === "goods" || intent === "need") {
    const cats = categories
      .toLowerCase()
      .split(/[,/]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const out: DeskKind[] = [];
    if (cats.some((c) => c.includes("cloth"))) out.push("goods-clothes");
    if (cats.some((c) => c.includes("furn"))) out.push("goods-furniture");
    if (cats.some((c) => c.includes("house"))) out.push("goods-household");
    return out.length ? out : ["goods-household"];
  }
  if (intent === "time" || intent === "hand") return ["time"];
  if (intent === "seal") return ["seal"];
  if (intent === "buying") return ["buying"];
  if (intent === "org") return ["org"];
  if (intent === "mission") return ["mission"];
  if (intent === "av") return ["av"];
  if (intent === "member" || intent === "website") return ["member"];
  if (intent === "contact") return ["contact"];
  return ["time"];
}

export function coversKind(stored: string, kind: string) {
  const list = stored
    .toLowerCase()
    .split(/[,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return list.includes("all") || list.includes(kind.toLowerCase());
}

export function routeRecipients(args: {
  kinds: string[];
  routes: { email: string; kinds: string; role: string }[];
  staff: { email: string; kinds: string; role: string; pickup: boolean; active: boolean }[];
  assignedEmail?: string;
}): string[] {
  const emails = new Set<string>();
  for (const route of args.routes) {
    const matches = args.kinds.some((k) => coversKind(route.kinds, k));
    if (route.role === "always" && (coversKind(route.kinds, "all") || matches)) {
      emails.add(route.email.toLowerCase());
    }
    if (route.role === "manager" && matches) {
      emails.add(route.email.toLowerCase());
    }
    if (route.role === "pickup" && matches && args.kinds.some(isPickupKind)) {
      emails.add(route.email.toLowerCase());
    }
  }
  for (const person of args.staff) {
    if (!person.active) continue;
    const matches = args.kinds.some((k) => coversKind(person.kinds, k));
    if (person.role === "super") emails.add(person.email.toLowerCase());
    if (person.role === "manager" && matches) emails.add(person.email.toLowerCase());
    if (person.pickup && matches && args.kinds.some(isPickupKind)) {
      emails.add(person.email.toLowerCase());
    }
  }
  if (args.assignedEmail) emails.add(args.assignedEmail.toLowerCase());
  return [...emails].filter(Boolean);
}

export function inquirySubject(kind: string, name: string) {
  return `United Under God — ${kindLabel(kind)} from ${name}`;
}

export function inquiryBody(row: {
  kind: string;
  kinds: string;
  name: string;
  email: string;
  phone: string;
  organization: string;
  city: string;
  address: string;
  message: string;
  details: string;
  scheduled_for?: string;
  assigned_name?: string;
}) {
  let details: Record<string, string> = {};
  try {
    details = JSON.parse(row.details || "{}") as Record<string, string>;
  } catch {
    details = {};
  }
  const lines = [
    `Kind: ${kindLabel(row.kind)}`,
    row.kinds && row.kinds !== row.kind ? `Also: ${row.kinds}` : "",
    `Name: ${row.name}`,
    row.organization ? `Organization: ${row.organization}` : "",
    row.email ? `Email: ${row.email}` : "",
    row.phone ? `Phone: ${row.phone}` : "",
    row.city ? `City: ${row.city}` : "",
    row.address ? `Address: ${row.address}` : "",
    details.vehicle ? `Vehicle: ${details.vehicle}` : "",
    details.helpers ? `People to lift: ${details.helpers}` : "",
    details.pickupDay ? `Days: ${details.pickupDay}` : "",
    details.pickupWindow ? `Window: ${details.pickupWindow}` : "",
    details.categories ? `What it is: ${details.categories}` : "",
    details.poundsPerWeek ? `Pounds / week: ${details.poundsPerWeek}` : "",
    row.scheduled_for ? `Scheduled: ${row.scheduled_for}` : "",
    row.assigned_name ? `Assigned to: ${row.assigned_name}` : "",
    row.message ? `Notes: ${row.message}` : "",
    details.spamReasons ? `Held as spam: ${details.spamReasons}` : "",
    "",
    `Open the desk: ${DESK_URL}`,
  ];
  return lines.filter((line, i) => line !== "" || i === lines.length - 2).join("\n");
}

export type InquiryNoticeRow = {
  kind: string;
  kinds: string;
  name: string;
  email: string;
  phone: string;
  organization: string;
  city: string;
  address: string;
  message: string;
  details: string;
  scheduled_for?: string;
  assigned_name?: string;
  created_at?: string;
};

/**
 * Goods pickups are accepted on this site (`/give` → goods). Food pickup
 * scheduling belongs to Plenty, so a food donor record is not an arrival.
 */
/** A message from the Contact us page. Always reaches the owner inbox. */
export function isContactMessage(kind: string) {
  return kind === "contact";
}

export function isArrivalRequest(kind: string) {
  return kind.startsWith("goods-");
}

export function pickupAttentionSubject(name: string) {
  return `Pickup request needs your attention: ${name}`;
}

function detailMap(details: string) {
  try {
    const value = JSON.parse(details || "{}") as Record<string, string>;
    return value && typeof value === "object" ? value : {};
  } catch {
    return {} as Record<string, string>;
  }
}

export function pickupAttentionBody(row: InquiryNoticeRow) {
  const details = detailMap(row.details);
  const when =
    [details.pickupDay, details.pickupWindow, row.scheduled_for]
      .map((part) => (part ?? "").trim())
      .filter(Boolean)
      .join(" · ") || "(no day or window given)";
  const where =
    [row.address, row.city]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(", ") || "(no address given)";
  const what =
    [details.categories, details.vehicle, details.helpers, row.message]
      .map((part) => (part ?? "").trim())
      .filter(Boolean)
      .join(" · ") || "(no items given)";
  const lines = [
    `When: ${when}`,
    `Where: ${where}`,
    `What: ${what}`,
    `Organization: ${row.organization.trim() || "(none given)"}`,
    `Contact: ${row.name}`,
    `Email: ${row.email.trim() || "(none given)"}`,
    `Phone: ${row.phone.trim() || "(none given)"}`,
    row.created_at ? `Submitted: ${row.created_at}` : "",
    "",
    `Review it: ${DESK_URL}`,
  ];
  return lines.filter((line, i) => line !== "" || i === lines.length - 2).join("\n");
}

export function buildInquiryNotice(args: {
  inquiry: InquiryNoticeRow;
  routes: { email: string; kinds: string; role: string }[];
  staff: { email: string; kinds: string; role: string; pickup: boolean; active: boolean }[];
  extra?: string[];
}): { to: string[]; subject: string; text: string } {
  const kinds = args.inquiry.kinds
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const to = routeRecipients({
    kinds,
    routes: args.routes,
    staff: args.staff,
    assignedEmail: args.extra?.[0],
  });
  for (const email of args.extra ?? []) to.push(email);
  // OWNER_EMAIL is the literal lincoln@unitedundergod.org. Not an env var.
  if (isArrivalRequest(args.inquiry.kind)) to.push(OWNER_EMAIL);
  // Owner (2026-12-16): Contact us messages go to lincoln@unitedundergod.org.
  if (isContactMessage(args.inquiry.kind)) to.push(OWNER_EMAIL);
  const unique = [
    ...new Set(to.map((email) => email.trim().toLowerCase()).filter(Boolean)),
  ];
  if (!isArrivalRequest(args.inquiry.kind)) {
    return {
      to: unique,
      subject: inquirySubject(args.inquiry.kind, args.inquiry.name),
      text: inquiryBody(args.inquiry),
    };
  }
  return {
    to: unique,
    subject: pickupAttentionSubject(args.inquiry.name),
    text: pickupAttentionBody(args.inquiry),
  };
}

/** Saved, but notify_routes could not be read. One hardcoded owner, no route list. */
export function ownerFallbackNotice(inquiry: InquiryNoticeRow) {
  const routed = buildInquiryNotice({
    inquiry,
    routes: [],
    staff: [],
  });
  return {
    to: [OWNER_EMAIL],
    subject: routed.subject,
    text: routed.text,
  };
}

/** Database write failed. The email is the only copy, and it goes only to the owner. */
export function unsavedOwnerNotice(inquiry: InquiryNoticeRow) {
  const headline = isArrivalRequest(inquiry.kind)
    ? pickupAttentionSubject(inquiry.name)
    : inquirySubject(inquiry.kind, inquiry.name);
  return {
    to: [OWNER_EMAIL],
    subject: `NOT SAVED — ${headline}`,
    text: [
      "NOT SAVED. The database write failed. This email is the only copy.",
      "",
      inquiryBody(inquiry),
    ].join("\n"),
  };
}
