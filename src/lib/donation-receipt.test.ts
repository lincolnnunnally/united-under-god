import assert from "node:assert/strict";
import { test } from "node:test";
import { giftFromSession, receiptEmail, recentGifts, sendReceiptOnce, type Gift } from "./donation-receipt.ts";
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
  const sql = await freshProgramDb(["0020_donation_receipts.sql"]);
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
