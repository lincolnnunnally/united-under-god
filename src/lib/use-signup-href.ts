import { useRouterState } from "@tanstack/react-router";

/**
 * Where "Create a free account" goes: the sign-up form, then back to this page.
 * Any church, association, organization, or person may make one (owner,
 * 2026-12-02: the catalogs are for everyone, free or paid).
 */
export function useSignupHref(): string {
  const path = useRouterState({ select: (state) => state.location.pathname });
  return `/login?mode=create&next=${encodeURIComponent(path || "/buying")}`;
}
