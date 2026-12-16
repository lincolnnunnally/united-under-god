/**
 * A quiet spam screen for public forms (owner, 2026-12-14: a "volunteer" sign-up
 * that was an ad for swimsuits; the October one was a cleaning company's pitch).
 *
 * It never refuses anyone. A submission it flags is still saved, with status
 * "spam", but nobody is emailed. Staff see it on the desk under Spam and can
 * set it back to New if a real person was caught.
 *
 * It looks for what these share: links in the notes, and the stock phrases of a
 * sales pitch or a "long time no talk" ad. One weak sign alone is not enough.
 */

const LINK = /\bhttps?:\/\/\S+|\bwww\.\S+|\b[a-z0-9-]{2,}\.(?:store|shop|online|site|xyz|top|click|link|biz|info|io|co|ru|cn)\b/gi;

const PITCH = [
  "long time no talk",
  "hi again",
  "random, but",
  "have a look",
  "check it out",
  "check out",
  "click here",
  "limited time",
  "discount code",
  "promo code",
  "are you satisfied with your current",
  "quick question",
  "we work with",
  "we help businesses",
  "we specialize in",
  "seo",
  "backlink",
  "rank higher",
  "first page of google",
  "web design services",
  "lead generation",
  "free quote",
  "free trial",
  "crypto",
  "bitcoin",
  "investment opportunity",
  "loan",
  "casino",
  "unsubscribe",
  "spring break",
  "swimsuit",
];

export type SpamScreen = { spam: boolean; reasons: string[] };

function phrases(text: string) {
  const lower = text.toLowerCase();
  return PITCH.filter((phrase) =>
    /^[a-z]+$/.test(phrase) ? new RegExp(`\\b${phrase}\\b`).test(lower) : lower.includes(phrase),
  );
}

/** Lines our own pages add to the notes (the page it came from, the planner's summary link). */
const GENERATED_LINE = /^\s*(?:Sent from:|Committee summary:)/i;

/** Links to our own site are never a spam sign. */
function outsideLinks(text: string) {
  return (text.match(LINK) ?? []).filter((link) => !/(?:^|[/.])unitedundergod\.org\b/i.test(link));
}

/** Only what the visitor wrote: the lines our pages append are left out. */
export function visitorText(message: string) {
  return message
    .split("\n")
    .filter((line) => !GENERATED_LINE.test(line))
    .join("\n");
}

export function screenSubmission(input: { name: string; organization?: string; message?: string }): SpamScreen {
  const message = visitorText(input.message ?? "");
  const links = outsideLinks(message);
  const nameLinks = outsideLinks(`${input.name} ${input.organization ?? ""}`);
  const pitch = phrases(message);
  const reasons: string[] = [];
  if (nameLinks.length) reasons.push("a link in the name");
  if (links.length >= 2) reasons.push(`${links.length} links in the notes`);
  if (links.length === 1 && pitch.length) reasons.push(`a link with "${pitch[0]}"`);
  if (!links.length && pitch.length >= 2) reasons.push(`a sales pitch ("${pitch.slice(0, 2).join('", "')}")`);
  return { spam: reasons.length > 0, reasons };
}
