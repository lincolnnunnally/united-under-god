import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { DbUnavailableError, getSql, type Sql } from "@/lib/db";
import { assertStaff, deskSql } from "@/lib/source-actions";
import { isBuyingDbUnavailable } from "@/lib/source-store";
import {
  addSupplier,
  endSupplier,
  readCatalogControls,
  setEnrollment,
  supplierCandidates,
  type CatalogControls,
} from "@/lib/catalog-slots";

/**
 * Vendor slots on the desk (staff only): open or close a catalog to new
 * vendors, and name or end a program supplier by state. Plus one public read:
 * each catalog's enrollment and suppliers, for the catalog and price pages.
 */

/** Public: which catalogs are closed and who supplies where (no desk notes). A missing database reads as all open. */
export const catalogControlsFn = createServerFn({ method: "GET" })
  .validator(z.object({ categoryId: z.string().max(80).optional() }))
  .handler(async ({ data }): Promise<CatalogControls> => {
    try {
      const controls = await readCatalogControls(await getSql(), data.categoryId);
      // The supplier note is the desk's own (why it was chosen); it never leaves for the public.
      for (const control of Object.values(controls)) {
        control.suppliers = control.suppliers.map((supplier) => ({ ...supplier, note: "" }));
      }
      return controls;
    } catch (err) {
      if (err instanceof DbUnavailableError || isBuyingDbUnavailable(err)) return {};
      throw err;
    }
  });

export type CatalogSlotsDesk = {
  controls: CatalogControls;
  vendors: Awaited<ReturnType<typeof supplierCandidates>>;
};

async function deskView(sql: Sql): Promise<CatalogSlotsDesk> {
  return { controls: await readCatalogControls(sql), vendors: await supplierCandidates(sql) };
}

/** Our own checks throw plain Errors; a database error carries a code and is not shown. */
function plain(err: unknown): never {
  if (err instanceof Error && !("code" in err)) throw err;
  console.error("[catalog-slots] write failed:", err);
  throw new Error("That did not save. Please try again shortly.");
}

async function write(userId: string, work: (sql: Sql, by: string) => Promise<unknown>) {
  const by = await assertStaff(userId);
  const sql = await deskSql();
  try {
    await work(sql, by);
  } catch (err) {
    plain(err);
  }
  return deskView(sql);
}

export const readCatalogSlotsDeskFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    await assertStaff(context.userId);
    return deskView(await deskSql());
  });

export const setCatalogEnrollmentFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      categoryId: z.string().max(80),
      enrollment: z.enum(["open", "closed"]),
      note: z.string().max(300).optional().default(""),
    }),
  )
  .handler(async ({ data, context }) =>
    write(context.userId, (sql, by) => setEnrollment(sql, data, by)),
  );

export const addCatalogSupplierFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      categoryId: z.string().max(80),
      vendorId: z.string().max(80),
      states: z.array(z.string().max(4)).max(60),
      note: z.string().max(300).optional().default(""),
    }),
  )
  .handler(async ({ data, context }) =>
    write(context.userId, (sql, by) => addSupplier(sql, data, by)),
  );

export const endCatalogSupplierFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ supplierId: z.string().max(80) }))
  .handler(async ({ data, context }) =>
    write(context.userId, (sql, by) => endSupplier(sql, data.supplierId, by)),
  );
