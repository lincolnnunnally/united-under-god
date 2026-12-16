import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { DbUnavailableError, getSql } from "@/lib/db";
import { INQUIRY_UNREACHABLE } from "@/lib/desk";
import { sendHardcodedOwnerEmail, sendResendText } from "@/lib/desk-mail";
import { forwardInquiryToDashboard } from "@/lib/ops-report.server";
import { SITE_URL } from "@/lib/seo";
import { viewerMiddleware } from "@/lib/membership-actions";
import { assertStaff, deskSql } from "@/lib/source-actions";
import { isBuyingDbUnavailable } from "@/lib/source-store";
import { cleanNeed, createNeed, needConfirmationEmail, needNotice } from "@/lib/church-needs";
import {
  cleanPriceCheck,
  createPriceCheck,
  linkLineToNeed,
  needInputForLine,
  priceCheckEmail,
  priceCheckInquiry,
  priceCheckNotice,
  readPriceCheckByToken,
  readPriceChecksDesk,
  viewForViewer,
  type CleanPriceCheck,
  type PriceCheckView,
  type PriceChecksDesk,
} from "@/lib/price-check";

/**
 * Price check: the public form, the person's private page (token-addressed,
 * no account), asking for quotes on a line, and the desk's read (staff only).
 * The person's name and contact go only to the owner, the desk, and the
 * engine inbox; a line that becomes a need carries neither the supplier's
 * name nor what they pay.
 */

const mail = ({ to, subject, text }: { to: string; subject: string; text: string }) =>
  sendResendText({ to, subject, text, apiKey: process.env.RESEND_API_KEY });

function ownerMail(notice: { subject: string; text: string }) {
  return sendHardcodedOwnerEmail({
    subject: notice.subject,
    text: notice.text,
    apiKey: process.env.RESEND_API_KEY,
    logKind: "buying",
    logLabel: "routes",
  }).catch(() => ({ sent: 0, attempted: 1 }));
}

async function publicSql() {
  try {
    return await getSql();
  } catch (err) {
    if (!isBuyingDbUnavailable(err)) throw err;
    throw new DbUnavailableError("The database is not available, so this was not saved.");
  }
}

async function callerIp() {
  const { requestIp } = await import("@/lib/request-ip.server");
  return requestIp();
}

/** Our own checks throw plain Errors; a database error carries a code and is not shown. */
function plainError(err: unknown, fallback: string) {
  const plain = err instanceof Error && !("code" in err) && !(err instanceof DbUnavailableError);
  if (!plain) console.error("[price-check] write failed");
  return plain ? (err as Error).message : fallback;
}

const lineInput = z.object({
  catalogItem: z.string().max(80).optional().default(""),
  description: z.string().max(400).optional().default(""),
  supplier: z.string().max(400).optional().default(""),
  unitPrice: z.string().max(40).optional().default(""),
  unit: z.string().max(80).optional().default(""),
  quantity: z.string().max(40).optional().default(""),
  frequency: z.string().max(40).optional().default(""),
});

const checkInput = z.object({
  orgKind: z.string().max(40).optional().default(""),
  orgName: z.string().max(400),
  contactName: z.string().max(400),
  email: z.string().max(400),
  phone: z.string().max(100).optional().default(""),
  city: z.string().max(400),
  state: z.string().max(40),
  zip: z.string().max(40).optional().default(""),
  agreed: z.boolean(),
  lines: z.array(lineInput).max(60),
  /** Honeypot: people never see this field; a bot fills it. */
  hp: z.string().optional().default(""),
});

export type PriceCheckResult =
  { ok: true; saved: boolean; emailed: boolean; token: string } | { ok: false; error: string };

export const submitPriceCheckFn = createServerFn({ method: "POST" })
  .validator(checkInput)
  .handler(async ({ data }): Promise<PriceCheckResult> => {
    if (data.hp) return { ok: true, saved: true, emailed: false, token: "" };
    let clean: CleanPriceCheck;
    try {
      clean = cleanPriceCheck(data);
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Check the form and try again.",
      };
    }
    const ip = await callerIp();
    let saved: Awaited<ReturnType<typeof createPriceCheck>>;
    let sql: Awaited<ReturnType<typeof publicSql>>;
    try {
      sql = await publicSql();
      saved = await createPriceCheck(sql, data, { ip });
    } catch (err) {
      if (err instanceof Error && !("code" in err) && !(err instanceof DbUnavailableError)) {
        return { ok: false, error: err.message };
      }
      console.error("[price-check] check not saved");
      const sent = await ownerMail(priceCheckNotice(clean, { id: "(not saved)", saved: false }));
      return sent.sent > 0
        ? { ok: true, saved: false, emailed: true, token: "" }
        : { ok: false, error: INQUIRY_UNREACHABLE };
    }
    if (!saved) return { ok: true, saved: true, emailed: false, token: "" };
    const view = await readPriceCheckByToken(sql, saved.token).catch(() => null);
    let emailed = false;
    if (view?.state === "open") {
      const sent = await mail({
        to: clean.email,
        ...priceCheckEmail(clean, view, saved.token, SITE_URL),
      }).catch(() => ({ ok: false, error: "" }));
      emailed = sent.ok;
      if (!sent.ok) console.error(`[price-check] email failed check=${saved.id}`);
    }
    await ownerMail(
      priceCheckNotice(clean, {
        id: saved.id,
        saved: true,
        view: view?.state === "open" ? view : undefined,
      }),
    );
    await forwardInquiryToDashboard(priceCheckInquiry(clean, saved.id)).catch(() => undefined);
    return { ok: true, saved: true, emailed, token: saved.token };
  });

const tokenInput = z.object({ token: z.string().max(200) });

export const readPriceCheckFn = createServerFn({ method: "GET" })
  .middleware([viewerMiddleware])
  .validator(tokenInput)
  .handler(async ({ data, context }): Promise<PriceCheckView | { state: "unavailable" }> => {
    try {
      return viewForViewer(
        await readPriceCheckByToken(await publicSql(), data.token),
        context.access.canView,
      );
    } catch (err) {
      if (err instanceof DbUnavailableError || isBuyingDbUnavailable(err))
        return { state: "unavailable" };
      throw err;
    }
  });

/**
 * "Get quotes on this": the line becomes a need on the desk, through the same
 * createNeed every posted need goes through, with the same emails.
 */
export const requestQuotesFn = createServerFn({ method: "POST" })
  .middleware([viewerMiddleware])
  .validator(tokenInput.extend({ lineId: z.string().max(80) }))
  .handler(async ({ data, context }) => {
    try {
      const sql = await publicSql();
      const { need } = await needInputForLine(sql, data);
      const clean = cleanNeed(need);
      const saved = await createNeed(sql, need, { ip: await callerIp() });
      if (!saved) throw new Error("That did not save. Please try again shortly.");
      await linkLineToNeed(sql, data.lineId, saved.id);
      await mail({ to: clean.email, ...needConfirmationEmail(clean, saved.token, SITE_URL) }).catch(
        () => undefined,
      );
      await ownerMail(needNotice(clean, { id: saved.id, saved: true }));
      return {
        ok: true as const,
        view: viewForViewer(await readPriceCheckByToken(sql, data.token), context.access.canView),
      };
    } catch (err) {
      return {
        ok: false as const,
        error: plainError(err, "That did not save. Please try again shortly."),
      };
    }
  });

// ---------------------------------------------------------------------------
// The desk (staff only)
// ---------------------------------------------------------------------------

export type PriceChecksDeskView = PriceChecksDesk & {
  /** False when migrations/0020_price_checks.sql is not applied yet. */
  ready: boolean;
};

export const readPriceChecksDeskFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<PriceChecksDeskView> => {
    await assertStaff(context.userId);
    try {
      return { ...(await readPriceChecksDesk(await deskSql())), ready: true };
    } catch (err) {
      const code = err && typeof err === "object" && "code" in err ? String(err.code) : "";
      if (code === "42P01") return { checks: [], leads: [], ready: false };
      throw err;
    }
  });

export type { CheckedLine, PriceCheckView, SupplierLead } from "@/lib/price-check";
