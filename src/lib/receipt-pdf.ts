import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import type { Gift } from "./donation-receipt.ts";
import { EIN, LEGAL_NAME, money } from "./giving-shared.ts";

/**
 * The printable receipt attached to every donation receipt email (owner, 2026-12-05: "some
 * sort of PDF that could be printed out and kept on file ... to be used for taxes later").
 * One US Letter page, black on white so it prints cleanly and files with tax papers. It says
 * the same as the email (donation-receipt.ts receiptEmail): legal name, 501(c)(3) status, EIN,
 * donor, amount, date paid, reference, and the no-goods-or-services statement.
 *
 * Imported by node's test runner: relative imports, no framework code.
 */

const INK = rgb(0.067, 0.067, 0.067);
const MUTED = rgb(0.36, 0.34, 0.31);
const RULE = rgb(0.6, 0.52, 0.4);
/** The seal's stone (#C9B08C), a shade darker so it holds up on a home printer. */
const STONE = rgb(0.66, 0.55, 0.38);

/**
 * The battle-standard seal as line art: the shield-U and spear-cross paths of public/favicon.svg,
 * without its dark tile, inside a full ring. (The favicon's ring is an open arc with a gap at the
 * bottom; at receipt size the gap read as cut off, so the owner asked for it closed, 2026-12-05.)
 * In the favicon's coordinates the ring is centred at (476, 270), radii 222 to 242.
 */
const RING = { cx: 476, cy: 270, outer: 242, inner: 222 };
const SEAL_PATHS = [
  "M382 150L326 150L335 159L335 338C335 392 400 432 476 466C552 432 617 392 617 338L617 159L626 150L570 150L570 325Q570 375 492.5 402L459.5 402Q382 375 382 325Z",
  "M476 90L492.5 107L492.5 176L543 176L543 207L492.5 207L492.5 410L459.5 410L459.5 207L409 207L409 176L459.5 176L459.5 107Z",
];

/**
 * The PDF's standard fonts only draw Windows-1252 text. A donor's name can hold anything, so
 * Western European accents are kept, curly quotes and dashes become plain ones, other accents
 * are taken off where Unicode allows it, and anything still undrawable (Ł, Chinese, an emoji)
 * becomes "?" instead of failing the receipt. The email always has the name as given.
 */
export function printable(text: string): string {
  const kept = [...text.normalize("NFC")].map((ch) => {
    const code = ch.codePointAt(0) ?? 0;
    if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) return ch;
    if (ch === "’" || ch === "‘") return "'";
    if (ch === "“" || ch === "”") return '"';
    if (ch === "–" || ch === "—") return "-";
    const base = ch.normalize("NFKD").replace(/[̀-ͯ]/g, "");
    return [...base].every((c) => (c.codePointAt(0) ?? 0) <= 0xff) && base ? base : "?";
  });
  return kept.join("").replace(/\s+/g, " ").trim();
}

function longDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "America/New_York",
  });
}

/** A long reference (a Checkout session id) broken into pieces that fit. */
function chunk(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  let piece = "";
  for (const ch of text) {
    if (font.widthOfTextAtSize(piece + ch, size) > width && piece) {
      out.push(piece);
      piece = "";
    }
    piece += ch;
  }
  if (piece) out.push(piece);
  return out;
}

/**
 * Words onto lines no wider than `width`. A word wider than the line on its own (an email
 * address has no spaces; a name can be one long word) is broken into pieces that fit.
 */
export function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    if (font.widthOfTextAtSize(word, size) <= width) {
      line = word;
    } else {
      const pieces = chunk(word, font, size, width);
      line = pieces.pop() ?? "";
      lines.push(...pieces);
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** The file name a donor saves: "United-Under-God-receipt-2026-12-05.pdf". */
export function receiptFileName(gift: Gift): string {
  const day = new Date(gift.paidAt).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  return `United-Under-God-receipt-${day}.pdf`;
}

/** The receipt as PDF bytes. */
export async function receiptPdf(gift: Gift, issuedAt: Date = new Date()): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Donation receipt - ${LEGAL_NAME}`);
  pdf.setAuthor(LEGAL_NAME);
  pdf.setSubject(`Receipt for a gift of ${money(gift.amountCents)}`);
  pdf.setCreationDate(issuedAt);

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const page = pdf.addPage([612, 792]);
  const left = 72;
  const right = 612 - 72;
  const width = right - left;
  let y = 720;

  const text = (value: string, opts: { size?: number; font?: PDFFont; color?: typeof INK; x?: number } = {}) => {
    page.drawText(printable(value), {
      x: opts.x ?? left,
      y,
      size: opts.size ?? 11,
      font: opts.font ?? regular,
      color: opts.color ?? INK,
    });
  };
  const rule = (thickness = 1) => {
    page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness, color: RULE });
  };

  // The seal at the top right, about 63 points tall, clear of the rule below the header.
  const sealScale = 0.13;
  const ringTop = 752;
  const originX = right - (RING.cx + RING.outer) * sealScale;
  const originY = ringTop + (RING.cy - RING.outer) * sealScale;
  page.drawCircle({
    x: originX + RING.cx * sealScale,
    y: originY - RING.cy * sealScale,
    size: ((RING.outer + RING.inner) / 2) * sealScale,
    borderWidth: (RING.outer - RING.inner) * sealScale,
    borderColor: STONE,
  });
  for (const path of SEAL_PATHS) {
    page.drawSvgPath(path, { x: originX, y: originY, scale: sealScale, color: STONE });
  }
  text(LEGAL_NAME, { size: 20, font: bold });
  y -= 18;
  text(`501(c)(3) nonprofit  |  EIN ${EIN}  |  unitedundergod.org`, { size: 10, color: MUTED });
  y -= 22;
  rule(1.5);
  y -= 40;
  text("Donation receipt", { size: 16, font: bold });
  y -= 18;
  text("Keep this receipt with your tax records.", { size: 10, color: MUTED });
  y -= 36;

  const rows: [string, string][] = [
    ["Donor", gift.name || gift.email],
    ["Email", gift.email],
    ["Amount", `${money(gift.amountCents)}${gift.monthly ? " (first gift of a monthly gift)" : ""}`],
    ["Date paid", longDate(gift.paidAt)],
    ["Kind of gift", "Cash (card payment)"],
  ];
  for (const [label, value] of rows) {
    text(label, { size: 11, color: MUTED });
    for (const line of wrap(printable(value), bold, 11, width - 130)) {
      text(line, { size: 11, font: bold, x: left + 130 });
      y -= 16;
    }
    y -= 6;
  }
  text("Reference", { size: 11, color: MUTED });
  for (const piece of chunk(gift.sessionId, regular, 9, width - 130)) {
    text(piece, { size: 9, x: left + 130 });
    y -= 13;
  }
  y -= 24;
  rule();
  y -= 26;

  const statement = [
    `${LEGAL_NAME} is a tax-exempt organization under section 501(c)(3) of the Internal Revenue Code. EIN ${EIN}.`,
    "No goods or services were provided in exchange for this contribution.",
    "Thank you. Your gift goes into the work: tools churches use, meals through food pantries, and people on mission.",
  ];
  for (const paragraph of statement) {
    for (const line of wrap(paragraph, regular, 11, width)) {
      text(line, { size: 11 });
      y -= 16;
    }
    y -= 8;
  }

  y = 72;
  text(`Issued ${longDate(issuedAt.toISOString())} by ${LEGAL_NAME} Questions: reply to the receipt email.`, {
    size: 8,
    color: MUTED,
  });

  return pdf.save();
}

