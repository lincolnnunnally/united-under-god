import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { DbUnavailableError, getSql } from "@/lib/db";
import { isBuyingDbUnavailable } from "@/lib/source-store";
import { sessionVendorId } from "@/lib/vendor-portal-store";
import { sendHardcodedOwnerEmail } from "@/lib/desk-mail";
import {
  openCallCounts,
  openCallPricesNotice,
  readOpenCall,
  submitOpenCallPrices,
  type OpenCallResult,
  type OpenCallView,
} from "@/lib/open-calls";

/**
 * Open price calls (/buying/prices). Reading the list of calls is public; a
 * call's form and saving prices need the vendor portal session and act only on
 * that vendor's own prices.
 */

async function buyingSql() {
  try {
    return await getSql();
  } catch (err) {
    if (!isBuyingDbUnavailable(err)) throw err;
    throw new DbUnavailableError("The database is not available, so this was not saved.");
  }
}

async function currentVendor(): Promise<string | null> {
  const { readPortalCookie } = await import("@/lib/vendor-session.server");
  const token = readPortalCookie();
  if (!token) return null;
  return sessionVendorId(await buyingSql(), token);
}

/** Our own checks throw plain Errors; a database error carries a code and is not shown. */
function plainError(err: unknown, fallback: string) {
  const plain = err instanceof Error && !("code" in err);
  if (!plain) console.error("[open-call] write failed:", err);
  return plain ? (err as Error).message : fallback;
}

/** Vendors pricing each catalog so far. Public. */
export const openCallCountsFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ counts: Record<string, number>; unavailable: boolean }> => {
    try {
      return { counts: Object.fromEntries(await openCallCounts(await buyingSql())), unavailable: false };
    } catch (err) {
      if (err instanceof DbUnavailableError || isBuyingDbUnavailable(err)) return { counts: {}, unavailable: true };
      throw err;
    }
  },
);

export type OpenCallRead =
  | { state: "signed_out" }
  | { state: "unavailable" }
  | { state: "ok"; view: OpenCallView };

export const readOpenCallFn = createServerFn({ method: "GET" })
  .validator(z.object({ categoryId: z.string().max(80) }))
  .handler(async ({ data }): Promise<OpenCallRead> => {
    try {
      const vendorId = await currentVendor();
      if (!vendorId) return { state: "signed_out" };
      return { state: "ok", view: await readOpenCall(await buyingSql(), data.categoryId, vendorId) };
    } catch (err) {
      if (err instanceof DbUnavailableError || isBuyingDbUnavailable(err)) return { state: "unavailable" };
      throw err;
    }
  });

const line = z.object({
  product: z.string().max(400).optional().default(""),
  sku: z.string().max(200).optional().default(""),
  unitPrice: z.string().max(40).optional().default(""),
  unit: z.string().max(100).optional().default(""),
  minOrder: z.string().max(200).optional().default(""),
  notes: z.string().max(1000).optional().default(""),
  publicPrice: z.string().max(40).optional().default(""),
  publicSource: z.string().max(800).optional().default(""),
});

export const submitOpenCallFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      categoryId: z.string().max(80),
      lines: z.array(line.extend({ itemId: z.string().max(80) })).max(1000),
      added: z.array(line.extend({ name: z.string().max(400) })).max(400).optional().default([]),
      priceContact: z.object({
        name: z.string().max(400),
        title: z.string().max(400),
        email: z.string().max(400),
        phone: z.string().max(100),
      }),
      attested: z.boolean(),
    }),
  )
  .handler(
    async ({ data }): Promise<{ ok: true; result: OpenCallResult; view: OpenCallView } | { ok: false; error: string }> => {
      try {
        const vendorId = await currentVendor();
        if (!vendorId) throw new Error("Your portal session ended. Sign in again.");
        const sql = await buyingSql();
        const { requestIp } = await import("@/lib/request-ip.server");
        const result = await submitOpenCallPrices(sql, vendorId, { ...data, ip: requestIp() });
        const view = await readOpenCall(sql, data.categoryId, vendorId);
        // The owner hears of every save, so a dealer's prices never sit unseen. Mail failing does not undo the save.
        const notice = openCallPricesNotice(view, result, data.priceContact, data.added.length);
        await sendHardcodedOwnerEmail({
          ...notice,
          apiKey: process.env.RESEND_API_KEY,
          logKind: "open-call-prices",
          logLabel: "routes",
        }).catch(() => undefined);
        return { ok: true, result, view };
      } catch (err) {
        return { ok: false, error: plainError(err, "Your prices did not save. Please try again shortly.") };
      }
    },
  );
