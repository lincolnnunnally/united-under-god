import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import type { AppEntry } from "@/lib/content";

function hostOf(href: string) {
  try {
    return new URL(href).host.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** One app or resource: who it is for, what it does, and where it lives. Used on /resources. */
export function AppCard({ app, anchor = false }: { app: AppEntry; anchor?: boolean }) {
  const internal = app.href.startsWith("/");
  const linkClass =
    "mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-forest underline-offset-4 hover:underline";
  return (
    <article
      id={anchor ? app.slug : undefined}
      className="flex h-full scroll-mt-24 flex-col rounded-xl bg-cream p-5 shadow-[var(--shadow-border)]"
    >
      <h3 className="font-display text-lg">{app.name}</h3>
      <p className="mt-1 text-xs font-semibold tracking-[0.06em] text-subtle">For: {app.who}</p>
      <p className="mt-2 flex-1 text-sm text-muted">{app.blurb}</p>
      {internal ? (
        <Link to={app.href as "/bible"} className={linkClass}>
          Open {app.name}
          <ArrowRight className="size-4 shrink-0" />
        </Link>
      ) : (
        <a href={app.href} target="_blank" rel="noopener" className={linkClass}>
          Visit {app.name} at {hostOf(app.href)}
          <ArrowUpRight className="size-4 shrink-0" />
        </a>
      )}
    </article>
  );
}
