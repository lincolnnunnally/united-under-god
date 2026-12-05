import assert from "node:assert/strict";
import { test } from "node:test";
import {
  STALE_CLAIM_MINUTES,
  giftFromSession,
  receiptEmail,
  recentGifts,
  sendReceiptOnce,
  type Gift,
} from "./donation-receipt.ts";
import { freshProgramDb } from "./program-test-db.ts";

function session(overrides: Record<string, unknown> = {}) {
  return {
    id: "cs_live_abc123",
    object: "checkout.session",
    mode: "payment",
    status: "complete",
    payment_status: "paid",
    amount_total: 5000,
    created: 1796475000,
    customer_details: { email: "donor@example.com" },
    customer_email: "donor@example.com",
    metadata: { kind: "donation", donor_name: "Ruth Hale", app: "united-under-god" },
    ...overrides,
  };
}

test("only a paid donation becomes a gift", () => {
  const gift = giftFromSession(session());
  assert.ok(gift);
  assert.equal(gift.amountCents, 5000);
  assert.equal(gift.email, "donor@example.com");
  assert.equal(gift.monthly, false);
  assert.equal(giftFromSession(session({ mode: "subscription" }))?.monthly, true);
  // A member church's checkout, an unpaid or expired session, or no email: no receipt.
  assert.equal(giftFromSession(session({ metadata: { kind: "membership" } })), null);
  assert.equal(giftFromSession(session({ payment_status: "unpaid" })), null);
  assert.equal(giftFromSession(session({ status: "expired" })), null);
  assert.equal(giftFromSession(session({ customer_details: {}, customer_email: "" })), null);
});

test("the receipt carries what a donor needs for taxes", () => {
  const mail = receiptEmail(giftFromSession(session()) as Gift);
  assert.equal(mail.to, "donor@example.com");
  assert.match(mail.subject, /\$50 gift/);
  for (const part of [
    "United Under God, Inc.",
    "EIN: 81-3554390",
    "Amount: $50",
    "Reference: cs_live_abc123",
    "No goods or services were provided in exchange for this contribution.",
    "Dear Ruth Hale",
  ]) {
    assert.ok(mail.text.includes(part), part);
  }
  assert.match(mail.text, /Date: \w+ \d{1,2}, \d{4}/);
  const monthly = receiptEmail(giftFromSession(session({ mode: "subscription", metadata: { kind: "donation" } })) as Gift);
  assert.match(monthly.text, /monthly gift/);
  assert.match(monthly.text, /Dear friend/);
});

test("each gift is receipted once, and a failed email is tried again", async () => {
  const sql = await freshProgramDb(["0020_donation_receipts.sql", "0021_donation_receipt_claims.sql"]);
  const gift = giftFromSession(session()) as Gift;
  const sent: string[] = [];
  const ok = async (mail: { to: string }) => {
    sent.push(mail.to);
    return { ok: true, error: "" };
  };

  assert.equal(await sendReceiptOnce(sql, gift, async () => ({ ok: false, error: "down" })), "failed");
  assert.equal(await sendReceiptOnce(sql, gift, async () => {
    throw new Error("network");
  }), "failed");
  assert.equal(sent.length, 0);

  assert.equal(await sendReceiptOnce(sql, gift, ok), "sent");
  assert.equal(await sendReceiptOnce(sql, gift, ok), "already-sent");
  assert.deepEqual(sent, ["donor@example.com"]);

  // The webhook and the sweep at the same moment still send one email.
  const other = { ...gift, sessionId: "cs_live_other" };
  const results = await Promise.all([sendReceiptOnce(sql, other, ok), sendReceiptOnce(sql, other, ok)]);
  assert.deepEqual(results.sort(), ["already-sent", "sent"]);
  assert.equal(sent.length, 2);
});

test("the sweep reads every page of recent sessions and keeps only paid gifts", async () => {
  const pages = [
    { data: [session({ id: "cs_1" }), session({ id: "cs_2", metadata: { kind: "membership" } })], has_more: true },
    { data: [session({ id: "cs_3", payment_status: "unpaid" }), session({ id: "cs_4" })], has_more: false },
  ];
  const urls: string[] = [];
  const fetchImpl = (async (url: URL | string) => {
    urls.push(String(url));
    return new Response(JSON.stringify(pages[urls.length - 1]), { status: 200 });
  }) as typeof fetch;
  const gifts = await recentGifts("sk_test_x", { now: new Date("2026-12-05T12:00:00Z"), fetchImpl });
  assert.deepEqual(gifts.map((g) => g.sessionId), ["cs_1", "cs_4"]);
  assert.equal(urls.length, 2);
  assert.match(urls[1] ?? "", /starting_after=cs_2/);
  assert.match(urls[0] ?? "", /status=complete/);

  const failing = (async () => new Response("no", { status: 401 })) as typeof fetch;
  await assert.rejects(() => recentGifts("sk_bad", { fetchImpl: failing }), /401/);
});

test("a claim that never finished is taken again once it is stale", async () => {
  const sql = await freshProgramDb(["0020_donation_receipts.sql", "0021_donation_receipt_claims.sql"]);
  const gift = { ...(giftFromSession(session()) as Gift), sessionId: "cs_live_stuck" };
  const t0 = new Date("2026-12-05T12:00:00Z");
  // The function stopped mid-send: the claim is there, sent is false.
  await sql`
    insert into uug_donation_receipts (session_id, email, amount_cents, monthly, paid_at, sent, claimed_at)
    values (${gift.sessionId}, ${gift.email}, ${gift.amountCents}, ${false}, ${gift.paidAt}, ${false}, ${t0.toISOString()})
  `;
  const sent: string[] = [];
  const ok = async (mail: { to: string }) => {
    sent.push(mail.to);
    return { ok: true, error: "" };
  };
  const soon = new Date(t0.getTime() + (STALE_CLAIM_MINUTES - 1) * 60_000);
  assert.equal(await sendReceiptOnce(sql, gift, ok, soon), "already-sent", "a fresh claim belongs to its sender");
  const later = new Date(t0.getTime() + (STALE_CLAIM_MINUTES + 1) * 60_000);
  assert.equal(await sendReceiptOnce(sql, gift, ok, later), "sent");
  assert.equal(await sendReceiptOnce(sql, gift, ok, new Date(later.getTime() + 3_600_000)), "already-sent");
  assert.equal(sent.length, 1);
  const row = await sql<{ sent: boolean }>`select sent from uug_donation_receipts where session_id = ${gift.sessionId}`;
  assert.equal(row[0]?.sent, true);
});

test("the receipt date is when the gift was paid, not when Checkout opened", () => {
  // Opened 11:50 pm Eastern on December 31, paid 12:10 am January 1.
  const opened = Date.parse("2027-01-01T04:50:00Z") / 1000;
  const paid = Date.parse("2027-01-01T05:10:00Z") / 1000;
  const fromWebhook = giftFromSession(session({ created: opened }), paid) as Gift;
  assert.equal(fromWebhook.paidAt, new Date(paid * 1000).toISOString());
  assert.match(receiptEmail(fromWebhook).text, /Date: January 1, 2027/);
  const fromSweep = giftFromSession(
    session({ created: opened, payment_intent: { created: opened, latest_charge: { created: paid } } }),
  ) as Gift;
  assert.equal(fromSweep.paidAt, fromWebhook.paidAt);
  const monthly = giftFromSession(
    session({ created: opened, mode: "subscription", invoice: { status_transitions: { paid_at: paid } } }),
  ) as Gift;
  assert.equal(monthly.paidAt, fromWebhook.paidAt);
});
