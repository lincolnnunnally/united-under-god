import { createFileRoute } from "@tanstack/react-router";
import { cronTokenMatches } from "@/lib/cron-auth.server";
import { getSql } from "@/lib/db";
import { sendResendText } from "@/lib/desk-mail";
import { recentGifts, sendReceiptOnce, type ReceiptResult } from "@/lib/donation-receipt";

/**
 * The hourly receipt sweep, called by the Vercel cron in vercel.json with
 * `Authorization: Bearer $CRON_SECRET` (any other caller gets 401 and nothing happens).
 *
 * It lists paid gifts from Stripe for the last 14 days and sends the receipt for any that
 * has none yet: a webhook that failed, arrived before receipts existed, or never came.
 * Each gift is receipted once (uug_donation_receipts). The answer carries counts only.
 */
export const Route = createFileRoute("/api/cron/donation-receipts")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!cronTokenMatches(request)) {
          return Response.json({ ok: false, message: "A valid cron token is required." }, { status: 401 });
        }
        const key = process.env.STRIPE_SECRET_KEY?.trim();
        if (!key) return Response.json({ ok: false, message: "Stripe is not configured." }, { status: 503 });
        const sql = await getSql();
        const gifts = await recentGifts(key);
        const counts: Record<ReceiptResult, number> = { sent: 0, "already-sent": 0, failed: 0 };
        for (const gift of gifts) {
          const result = await sendReceiptOnce(sql, gift, (mail) =>
            sendResendText({ ...mail, apiKey: process.env.RESEND_API_KEY, mustArrive: true }),
          );
          counts[result] += 1;
        }
        if (counts.failed) console.error(`[donation] ${counts.failed} receipt(s) did not send; next hour retries`);
        return Response.json({ ok: counts.failed === 0, gifts: gifts.length, ...counts });
      },
    },
  },
});
