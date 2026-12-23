/**
 * The email service every app shares (AppEngine source-of-truth/shared-email.md).
 * Each key there signs with one name: SHARED_EMAIL_KEY is "United Under God", SHARED_EMAIL_KEY_AVL is
 * "Sanctuary AVL". Remove a key and redeploy to go back to this app's own sender (desk-mail.ts).
 *
 * Imported by node's test runner: relative imports, no framework code.
 */
const SEND_URL = "https://uqhqulrqcygsmmzdzemx.supabase.co/functions/v1/shared-email/v1/send";

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Our emails are plain text. The service needs HTML too: the same words, with the links made clickable. */
export function textToHtml(text: string): string {
  const body = text
    .split(/(https?:\/\/[^\s<>"]*[^\s<>"'.,;:!?)\]])/)
    .map((part, i) => (i % 2 ? `<a href="${escapeHtml(part)}">${escapeHtml(part)}</a>` : escapeHtml(part)))
    .join("");
  return `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;white-space:pre-wrap">${body}</div>`;
}

export type SharedResult = "sent" | "not_sent" | "unsure";

/**
 * "not_sent" means the service answered that nothing went out, so the app's own sender may step in.
 * "unsure" means it may have gone out. The log lines carry no address and no message.
 */
export async function sendShared(
  mail: {
    to: string;
    subject: string;
    text: string;
    replyTo: string;
    attachments?: { filename: string; content: string }[];
  },
  key: string,
  options: { fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<SharedResult> {
  try {
    const res = await (options.fetchImpl ?? fetch)(SEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "service",
        to: mail.to,
        subject: mail.subject,
        text: mail.text,
        html: textToHtml(mail.text),
        reply_to: mail.replyTo,
        external_ref: crypto.randomUUID(),
        ...(mail.attachments?.length ? { attachments: mail.attachments } : {}),
      }),
      signal: AbortSignal.timeout(options.timeoutMs ?? 20_000),
    });
    const body = (await res.json().catch(() => ({}))) as { send?: { status?: string }; error?: string };
    const status = body.send?.status;
    if (res.ok && status === "sent") return "sent";
    console.error(`[desk-mail] shared email did not send: ${res.status} ${status ?? body.error ?? ""}`.slice(0, 200));
    const nothingWent = [400, 401, 429, 503].includes(res.status) || (res.ok && status === "failed");
    return nothingWent ? "not_sent" : "unsure";
  } catch {
    console.error("[desk-mail] no answer from shared email");
    return "unsure";
  }
}
