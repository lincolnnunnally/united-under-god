import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * /apps became /resources (owner, 2026-12-02: every app is a resource of United
 * Under God, listed by who it serves). A browser keeps the #slug on a redirect,
 * and every app keeps its anchor in the A to Z list there.
 */
export const Route = createFileRoute("/apps")({
  beforeLoad: () => {
    throw redirect({ to: "/resources", statusCode: 301 });
  },
});
