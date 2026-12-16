import assert from "node:assert/strict";
import { test } from "node:test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { receiptMail, type Gift } from "./donation-receipt.ts";
import { printable, receiptFileName, receiptPdf, wrap } from "./receipt-pdf.ts";

const gift: Gift = {
  sessionId: "cs_live_agwx214VUQ1WceMxo9h1oLQopwwD4ah13z0MKGxopRrLxZXwIpDMmi4YZK",
  email: "donor@example.com",
  name: "Ruth Hale",
  amountCents: 5000,
  monthly: false,
  paidAt: "2026-12-05T13:07:01.000Z",
};

test("the receipt is a one-page PDF named for the day it was paid", async () => {
  const bytes = await receiptPdf(gift, new Date("2026-12-05T17:00:00Z"));
  assert.equal(Buffer.from(bytes.slice(0, 5)).toString(), "%PDF-");
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 1);
  assert.equal(doc.getTitle(), "Donation receipt - United Under God, Inc.");
  assert.equal(doc.getSubject(), "Receipt for a gift of $50");
  assert.equal(receiptFileName(gift), "United-Under-God-receipt-2026-12-05.pdf");
  // 11:30 pm Eastern on December 31 is still that day's receipt.
  assert.equal(
    receiptFileName({ ...gift, paidAt: "2027-01-01T04:30:00Z" }),
    "United-Under-God-receipt-2026-12-31.pdf",
  );
});

test("any donor name prints, and none can break the receipt", async () => {
  assert.equal(printable("José Muñoz"), "José Muñoz");
  assert.equal(printable("Łukasz"), "?ukasz");
  assert.equal(printable("Zoë   O’Brien"), "Zoë O'Brien");
  assert.equal(printable("Grace 🙏"), "Grace ?");
  for (const name of ["李明", "Grace 🙏", "Ἀνδρέας", ""]) {
    const bytes = await receiptPdf({ ...gift, name });
    assert.ok(bytes.length > 1000, name);
  }
});

test("the receipt email carries the PDF, and says so", async () => {
  const mail = await receiptMail(gift);
  assert.match(mail.text, /A printable PDF copy is attached\./);
  assert.equal(mail.attachments?.length, 1);
  const file = mail.attachments?.[0];
  assert.equal(file?.filename, "United-Under-God-receipt-2026-12-05.pdf");
  assert.equal(Buffer.from(file?.content ?? "", "base64").subarray(0, 5).toString(), "%PDF-");
});

test("a long email or one-word name wraps inside the page instead of running off it", async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const email = `${"a".repeat(200)}@${"b".repeat(100)}.example.com`;
  const lines = wrap(email, font, 11, 338);
  assert.ok(lines.length > 3);
  assert.equal(lines.join(""), email);
  for (const line of lines) assert.ok(font.widthOfTextAtSize(line, 11) <= 338, line);
  assert.deepEqual(wrap("Ruth Hale", font, 11, 338), ["Ruth Hale"]);
  const bytes = await receiptPdf({ ...gift, email, name: "W".repeat(200) });
  assert.ok(bytes.length > 1000);
});
