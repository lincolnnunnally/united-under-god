import { useState, type FormEvent, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { InquiryDone } from "@/components/inquiry-done";
import { INQUIRY_UNREACHABLE, OWNER_EMAIL } from "@/lib/desk";
import { submitInquiry } from "@/lib/desk-actions";
import { LEGAL } from "@/lib/content";
import { pageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/contact")({
  component: ContactPage,
  head: () =>
    pageHead({
      title: "Contact Us | United Under God",
      description:
        "Send United Under God a message. A question, a prayer request, an idea, or a way you want to help: we read every one and write back.",
      path: "/contact",
    }),
});

function ContactPage() {
  return (
    <SiteShell>
      <section className="mx-auto max-w-3xl px-5 py-16 md:px-8 md:py-20">
        <p className="text-xs font-semibold tracking-[0.18em] text-forest uppercase">Contact us</p>
        <h1 className="mt-3 text-4xl">Send us a message</h1>
        <p className="mt-4 max-w-prose text-muted">
          A question, a prayer request, an idea, or a way you want to help. We read every
          message and write back.
        </p>
        <p className="mt-3 text-sm text-muted">
          Rather use your own email? Write to{" "}
          <a href={`mailto:${OWNER_EMAIL}`} className="text-forest underline-offset-4 hover:underline">
            {OWNER_EMAIL}
          </a>
          .
        </p>
        <ContactForm className="mt-8" />
        <p className="mt-8 text-sm text-subtle">
          {LEGAL.name} is a {LEGAL.status}, EIN {LEGAL.ein}.
        </p>
      </section>
    </SiteShell>
  );
}

function ContactForm({ className }: { className?: string }) {
  const [done, setDone] = useState<{ saved: boolean; emailed: boolean } | null>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    if (!name || (!email && !phone)) {
      setError("A name and an email or phone let us write back.");
      return;
    }
    if (!message) {
      setError("Tell us what you would like to say.");
      return;
    }
    setSending(true);
    try {
      const result = await submitInquiry({
        data: {
          intent: "contact",
          name,
          email,
          phone,
          organization: String(data.get("organization") ?? "").trim(),
          orgType: "",
          city: String(data.get("city") ?? "").trim(),
          address: "",
          message,
          poundsPerWeek: "",
          pickupDay: "",
          pickupWindow: "",
          destination: "",
          categories: "",
          vehicle: "",
          helpers: "",
          hp: String(data.get("website") ?? ""),
        },
      });
      if (!result.ok) {
        setError(result.error || INQUIRY_UNREACHABLE);
        return;
      }
      setDone({ saved: result.saved, emailed: result.emailed });
    } catch {
      setError(INQUIRY_UNREACHABLE);
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <InquiryDone saved={done.saved} emailed={done.emailed} className={className}>
        <h3 className="mt-5 font-display text-2xl">Thank you. We have your message.</h3>
        <p className="mt-3 max-w-prose text-muted">We will write back soon.</p>
      </InquiryDone>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className={cn(
        "relative rounded-xl bg-cream p-5 shadow-[var(--shadow-border)] sm:p-7",
        className,
      )}
    >
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        className="absolute -left-[9999px] h-px w-px opacity-0"
        aria-hidden="true"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" htmlFor="contact-name">
          <Input id="contact-name" name="name" autoComplete="name" required />
        </Field>
        <Field label="Email" htmlFor="contact-email">
          <Input id="contact-email" name="email" type="email" autoComplete="email" />
        </Field>
        <Field label="Phone (optional)" htmlFor="contact-phone">
          <Input id="contact-phone" name="phone" type="tel" autoComplete="tel" />
        </Field>
        <Field label="City (optional)" htmlFor="contact-city">
          <Input id="contact-city" name="city" autoComplete="address-level2" />
        </Field>
        <Field
          label="Church or organization (optional)"
          htmlFor="contact-org"
          className="sm:col-span-2"
        >
          <Input id="contact-org" name="organization" autoComplete="organization" />
        </Field>
        <Field label="Your message" htmlFor="contact-message" className="sm:col-span-2">
          <Textarea id="contact-message" name="message" rows={6} required />
        </Field>
      </div>

      {error ? (
        <p className="mt-4 text-sm text-ink" role="alert">
          {error}
        </p>
      ) : null}

      <Button type="submit" className="mt-6 w-full sm:w-auto" disabled={sending}>
        {sending ? "Sending…" : "Send message"}
      </Button>
    </form>
  );
}

function Field({
  label,
  htmlFor,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}
