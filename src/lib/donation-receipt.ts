import type { Sql } from "./db.ts";
import { EIN, LEGAL_NAME, money } from "./giving-shared.ts";
import { receiptFileName, receiptPdf } from "./receipt-pdf.ts";

/**
 * Donation receipts. A gift on /give is a Stripe Checkout session with metadata kind=donation
 * (start-gift.ts). Owner (2026-12-05): a test gift charged the card but no receipt came. The site
 * had promised one "from Stripe", which only happens when the Stripe account's receipt emails are
 * on, and a Stripe receipt does not carry the EIN or the no-goods-or-services statement anyway.
 *
 * So United Under God sends its own: the webhook as soon as Stripe reports the payment, and an
 * hourly sweep (/api/cron/donation-receipts) for anything the webhook missed. uug_donation_receipts
 * makes it exactly once per Checkout session.
 *
 * Imported by node's test runner: relative imports, no framework code. Mail is passed in.
 */

export type Gift = {
  sessionId: string;
  email: string;
  name: string;
  amountCents: number;
  monthly: boolean;
  /** When the gift was made, as an ISO string. */
  paidAt: string;
};

type StripeSession = Record<string, unknown>;

function text(value: unknown) {
  return typeof value === "string" ? value : "";
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

/**
 * When the gift was paid, in Unix seconds: the charge (one-time gift) or the paid invoice (first
 * month of a monthly gift), when the sweep expanded them. The session's own `created` is when the
 * donor opened Checkout, which can be the day before; it is only the last resort.
 */
function paidSeconds(session: StripeSession): number {
  const intent = record(session.payment_intent);
  const charge = record(intent.latest_charge);
  const invoice = record(session.invoice);
  return (
    Number(charge.created) ||
    Number(record(invoice.status_transitions).paid_at) ||
    Number(intent.created) ||
    Number(session.created) ||
    0
  );
}

/**
 * A paid donation from a Checkout session, or null for anything else (a member church's checkout,
 * an unpaid or expired session, no email to send to). `paidAt` (Unix seconds) is the payment time
 * when the caller knows it: the webhook passes the event's time, which is when Checkout completed.
 */
export function giftFromSession(session: StripeSession, paidAt?: number): Gift | null {
  const metadata = record(session.metadata);
  if (text(metadata.kind) !== "donation") return null;
  if (text(session.status) && text(session.status) !== "complete") return null;
  if (text(session.payment_status) !== "paid") return null;
  const email = (text(record(session.customer_details).email) || text(session.customer_email)).trim();
  const amountCents = Math.round(Number(session.amount_total) || 0);
  const sessionId = text(session.id);
  if (!sessionId || !email.includes("@") || amountCents <= 0) return null;
  const seconds = Number(paidAt) || paidSeconds(session);
  return {
    sessionId,
    email,
    name: text(metadata.donor_name).trim(),
    amountCents,
    monthly: text(session.mode) === "subscription",
    paidAt: new Date((seconds || Date.now() / 1000) * 1000).toISOString(),
  };
}

function longDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "America/New_York",
  });
}

/** The receipt a donor keeps for their taxes. */
export function receiptEmail(gift: Gift) {
  const amount = money(gift.amountCents);
  const date = longDate(gift.paidAt);
  return {
    to: gift.email,
    subject: `Your receipt: ${amount} gift to United Under God`,
    text: [
      `${gift.name ? `Dear ${gift.name}` : "Dear friend"},`,
      "",
      gift.monthly
        ? `Thank you for your monthly gift. This is the receipt for your first gift of ${amount}.`
        : `Thank you for your gift of ${amount}.`,
      "",
      "Keep this email for your tax records. A printable PDF copy is attached.",
      "",
      `Organization: ${LEGAL_NAME}`,
      `EIN: ${EIN}`,
      `Amount: ${amount}${gift.monthly ? " (monthly)" : ""}`,
      `Date: ${date}`,
      `Reference: ${gift.sessionId}`,
      "",
      `${LEGAL_NAME} is a 501(c)(3) nonprofit. No goods or services were provided in exchange for this contribution.`,
      "",
      "Your gift goes into the work: tools churches use, meals through food pantries, and people on mission.",
      "",
      "Questions about your gift? Reply to this email.",
      "",
      "United Under God",
    ].join("\n"),
  };
}

export type ReceiptAttachment = { filename: string; content: string };

export type ReceiptMail = { to: string; subject: string; text: string; attachments?: ReceiptAttachment[] };

export type SendReceipt = (mail: ReceiptMail) => Promise<{ ok: boolean; error: string }>;

/**
 * The receipt email with its printable PDF (receipt-pdf.ts) attached, base64 as Resend takes it.
 * If the PDF cannot be made, the email still goes: the receipt is the email; the PDF is its copy.
 */
export async function receiptMail(gift: Gift): Promise<ReceiptMail> {
  const mail = receiptEmail(gift);
  try {
    const bytes = await receiptPdf(gift);
    return {
      ...mail,
      attachments: [{ filename: receiptFileName(gift), content: Buffer.from(bytes).toString("base64") }],
    };
  } catch {
    console.error("[donation] receipt PDF failed; sending the email without it");
    return {
      ...mail,
      text: mail.text.replace(" A printable PDF copy is attached.", ""),
    };
  }
}

export type ReceiptResult = "sent" | "already-sent" | "failed";

/** A claim that never finished (the function stopped mid-send) may be taken again after this. */
export const STALE_CLAIM_MINUTES = 10;

/**
 * Send the receipt for one gift, once. A sender first claims the gift, so a webhook and the sweep
 * at the same moment cannot both send it; only after the email is accepted is the row marked sent.
 * If the email fails the claim is released; if the function stops before that, the claim goes
 * stale and the next sweep takes it again.
 */
export async function sendReceiptOnce(
  sql: Sql,
  gift: Gift,
  send: SendReceipt,
  now: Date = new Date(),
): Promise<ReceiptResult> {
  const stamp = now.toISOString();
  const staleBefore = new Date(now.getTime() - STALE_CLAIM_MINUTES * 60_000).toISOString();
  const claimed = await sql<{ session_id: string }>`
    insert into uug_donation_receipts
      (session_id, email, amount_cents, monthly, paid_at, sent, claimed_at, sent_at)
    values
      (${gift.sessionId}, ${gift.email}, ${gift.amountCents}, ${gift.monthly}, ${gift.paidAt}, ${false}, ${stamp}, ${stamp})
    on conflict (session_id) do update set claimed_at = excluded.claimed_at
      where uug_donation_receipts.sent = false and uug_donation_receipts.claimed_at < ${staleBefore}
    returning session_id
  `;
  if (!claimed[0]) return "already-sent";
  let out: { ok: boolean; error: string };
  try {
    out = await send(await receiptMail(gift));
  } catch {
    out = { ok: false, error: "send threw" };
  }
  if (!out.ok) {
    // Best effort: if this delete fails too, the claim goes stale and is taken again.
    await sql`delete from uug_donation_receipts where session_id = ${gift.sessionId} and sent = false`.catch(
      () => undefined,
    );
    return "failed";
  }
  await sql`
    update uug_donation_receipts set sent = true, sent_at = ${new Date().toISOString()}
    where session_id = ${gift.sessionId}
  `;
  return "sent";
}

/** How far back the hourly sweep looks for gifts without a receipt. */
export const SWEEP_DAYS = 14;

/**
 * Paid donation sessions from Stripe in the last SWEEP_DAYS days (newest 100 per page, every
 * page). Only the fields a receipt needs are used.
 */
export async function recentGifts(
  secretKey: string,
  opts: { now?: Date; fetchImpl?: typeof fetch } = {},
): Promise<Gift[]> {
  const since = Math.floor((opts.now ?? new Date()).getTime() / 1000) - SWEEP_DAYS * 86400;
  const gifts: Gift[] = [];
  let after = "";
  for (let page = 0; page < 20; page += 1) {
    const url = new URL("https://api.stripe.com/v1/checkout/sessions");
    url.searchParams.set("limit", "100");
    url.searchParams.set("created[gte]", String(since));
    url.searchParams.set("status", "complete");
    // The payment time for the receipt date (paidSeconds).
    url.searchParams.append("expand[]", "data.payment_intent.latest_charge");
    url.searchParams.append("expand[]", "data.invoice");
    if (after) url.searchParams.set("starting_after", after);
    const res = await (opts.fetchImpl ?? fetch)(url, { headers: { Authorization: `Bearer ${secretKey}` } });
    if (!res.ok) throw new Error(`Stripe answered ${res.status} listing checkout sessions`);
    const body = (await res.json()) as { data?: StripeSession[]; has_more?: boolean };
    const rows = body.data ?? [];
    for (const row of rows) {
      const gift = giftFromSession(row);
      if (gift) gifts.push(gift);
    }
    if (!body.has_more || rows.length === 0) break;
    after = text(rows[rows.length - 1]?.id);
  }
  return gifts;
}
