import { isLicensed, SPEND_CATEGORIES, type SpendCategory } from "./church-spend.ts";

/**
 * Which catalog items an open price call asks for. Pure, so pages can use it
 * without loading the server code in open-calls.ts.
 *
 * Imported by node's test runner: relative imports, no framework code.
 */

export const OPEN_CALL_PATH = "/buying/prices";

/** The catalog's list items a price call asks for: everything not licensed (insurance and the like go by introduction). */
export function callItems(category: SpendCategory) {
  return category.subcategories
    .filter((sub) => !isLicensed(category, sub))
    .flatMap((sub) => sub.items.map((item) => ({ ...item, subcategory: sub.name })));
}

/** Catalogs that take a price call: at least one item outside the licensed parts. */
export function openCallCategories(): SpendCategory[] {
  return SPEND_CATEGORIES.filter((category) => callItems(category).length > 0);
}

export function openCallPath(categoryId: string) {
  return `${OPEN_CALL_PATH}/${categoryId}`;
}
