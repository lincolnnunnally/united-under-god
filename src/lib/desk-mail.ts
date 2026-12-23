import { OWNER_EMAIL } from "./desk.ts";
import { sendShared } from "./shared-mail.ts";

/** Verified Resend sending domain for this account: emails.unitedundergod.org */
export const DEFAULT_DESK_FROM =
  "United Under God <no-reply@emails.unitedundergod.org>";

/** The desk's verified sender, under the Sanctuary AVL name. */
export const SANCTUARY_AVL_FROM = DEFAULT_DESK_FROM.replace(/^[^<]*</, "Sanctuary AVL <");

/** Replies land in Lincoln's inbox. The From address stays on the verified subdomain. */
export const DESK_REPLY_TO = OWNER_EMAIL;

/** The shared email service's key for this sender name, or "" when that name has none and we send it ourselves. */
export function sharedKeyFor(
  from: string,
  env: { SHARED_EMAIL_KEY?: string; SHARED_EMAIL_KEY_AVL?: string } = process.env,
): string {
  if (from === DEFAULT_DESK_FROM) return env.SHARED_EMAIL_KEY?.trim() ?? "";
  if (from === SANCTUARY_AVL_FROM) return env.SHARED_EMAIL_KEY_AVL?.trim() ?? "";
  return "";
}

/** email_log stores the provider body, clipped so a Cloudflare HTML page cannot fill the row. */
export const RESEND_ERROR_LIMIT = 500;

export function deskFromAddress(env: { RESEND_FROM?: string } = process.env) {
  const override = env.RESEND_FROM?.trim();
  return override || DEFAULT_DESK_FROM;
}

export function clipResendError(body: string): string {
  return body.slice(0, RESEND_ERROR_LIMIT);
}

/** One Resend body for every send in this app. Callers do not set From or reply_to themselves. */
export function resendMessage(args: {
  to: string;
  subject: string;
  text: string;
  from?: string;
  /** Files as Resend takes them: a name and base64 content (a donation receipt's PDF). */
  attachments?: { filename: string; content: string }[];
}) {
  const from = args.from?.trim() || deskFromAddress();
  return {
    from,
    to: [args.to],
    reply_to: DESK_REPLY_TO,
    subject: args.subject,
    text: args.text,
    ...(args.attachments?.length ? { attachments: args.attachments } : {}),
  };
}

/**
 * The shared email service first (shared-mail.ts), our own Resend sender as the backup.
 * The inquiry row is already saved. A mail failure must not reject the submit.
 * The log line names the inquiry id and kind only — no addresses, no body.
 */
export async function sendResendText(args: {
  to: string;
  subject: string;
  text: string;
  apiKey?: string;
  from?: string;
  attachments?: { filename: string; content: string }[];
  fetchImpl?: typeof fetch;
  /** A missed one is worse than a second copy: our own sender steps in whenever the shared service doesn't confirm. */
  mustArrive?: boolean;
  /** Skip the shared service. It needs the database this app uses, so an email about that database can't use it. */
  ownSenderOnly?: boolean;
}): Promise<{ ok: boolean; error: string }> {
  const shared = args.ownSenderOnly ? "" : sharedKeyFor(args.from?.trim() || deskFromAddress());
  if (shared) {
    const result = await sendShared({ ...args, replyTo: DESK_REPLY_TO }, shared, {
      fetchImpl: args.fetchImpl,
      timeoutMs: args.mustArrive ? 8_000 : undefined,
    });
    if (result === "sent") return { ok: true, error: "" };
    if (result === "unsure" && !args.mustArrive) {
      return { ok: false, error: "shared email did not confirm; it may have gone out" };
    }
  }
  const key = args.apiKey?.trim();
  if (!key) return { ok: false, error: "" };
  try {
    const res = await (args.fetchImpl ?? fetch)("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(
        resendMessage({
          to: args.to,
          subject: args.subject,
          text: args.text,
          from: args.from,
          attachments: args.attachments,
        }),
      ),
    });
    if (!res.ok) {
      const error = clipResendError(await res.text());
      return { ok: false, error: error || "resend rejected" };
    }
    return { ok: true, error: "" };
  } catch {
    return { ok: false, error: "resend request failed" };
  }
}

/**
 * Resend only, to the literal owner address. No notify_routes read and no
 * email_log write, so it still works when the database is down.
 */
export async function sendHardcodedOwnerEmail(args: {
  subject: string;
  text: string;
  apiKey?: string;
  from?: string;
  fetchImpl?: typeof fetch;
  logKind: string;
  logLabel: "unsaved" | "routes";
}): Promise<{ sent: number; attempted: number }> {
  const result = await sendResendText({
    to: OWNER_EMAIL,
    subject: args.subject,
    text: args.text,
    apiKey: args.apiKey,
    from: args.from ?? deskFromAddress(),
    fetchImpl: args.fetchImpl,
    ownSenderOnly: true,
  });
  if (!result.ok) {
    console.error(
      `[desk-mail] ${args.logLabel} email failed kind=${args.logKind}`,
    );
    return { sent: 0, attempted: 1 };
  }
  return { sent: 1, attempted: 1 };
}

export async function finishDeskSend<T extends { sent: number; attempted: number }>(
  inquiry: { id: string; kind: string },
  send: () => Promise<T>,
): Promise<T | { sent: 0; attempted: 0 }> {
  try {
    const mail = await send();
    if (mail.sent < mail.attempted) {
      console.error(
        `[desk-mail] send failed inquiry=${inquiry.id} kind=${inquiry.kind} sent=${mail.sent} attempted=${mail.attempted}`,
      );
    }
    return mail;
  } catch {
    console.error(
      `[desk-mail] send failed inquiry=${inquiry.id} kind=${inquiry.kind}`,
    );
    return { sent: 0, attempted: 0 };
  }
}
