/**
 * Where a vendor returns after signing in to the portal: only a page in the
 * buying program (an open price call, say). Anything else is dropped, so a
 * sign-in link cannot send a vendor off the site.
 *
 * Imported by node's test runner and by pages: no framework code, no server code.
 */
export function safePortalNext(raw: string | undefined): string {
  const value = (raw ?? "").trim();
  return /^\/buying\/[a-z0-9/-]{0,120}$/.test(value) && !value.includes("//") ? value : "";
}
