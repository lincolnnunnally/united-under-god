import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_DESK_FROM, DESK_REPLY_TO, SANCTUARY_AVL_FROM, sendHardcodedOwnerEmail, sendResendText, sharedKeyFor } from "./desk-mail.ts";
import { textToHtml } from "./shared-mail.ts";

const mail = { to: "ada@example.org", subject: "Hi", text: "Hello", apiKey: "re_test" };
const answer = (status: number, body: unknown = {}) => () => new Response(JSON.stringify(body), { status });
const dead = () => {
  throw new Error("timed out");
};

/** A fetch that answers for the shared service and records who was asked. */
function mailers(shared: () => Response) {
  const calls: { who: string; key: string; body: Record<string, unknown> }[] = [];
  const fetchImpl = (async (url: string, init: { body: string; headers: Record<string, string> }) => {
    const who = url.includes("shared-email") ? "shared" : "own";
    calls.push({ who, key: init.headers.Authorization!, body: JSON.parse(init.body) });
    return who === "shared" ? shared() : new Response("{}");
  }) as unknown as typeof fetch;
  return { fetchImpl, calls, who: () => calls.map((call) => call.who).join(",") };
}

const realError = console.error;
beforeEach(() => {
  process.env.SHARED_EMAIL_KEY = "k-uug";
  process.env.SHARED_EMAIL_KEY_AVL = "k-avl";
  console.error = () => undefined;
});
afterEach(() => {
  delete process.env.SHARED_EMAIL_KEY;
  delete process.env.SHARED_EMAIL_KEY_AVL;
  console.error = realError;
});

test("the shared service sends it, replies go to the owner, and a receipt keeps its PDF", async () => {
  const m = mailers(answer(200, { send: { status: "sent" } }));
  const attachments = [{ filename: "receipt.pdf", content: "aGk=" }];
  assert.deepEqual(await sendResendText({ ...mail, attachments, fetchImpl: m.fetchImpl }), { ok: true, error: "" });
  assert.equal(m.who(), "shared");
  assert.equal(m.calls[0]!.key, "Bearer k-uug");
  assert.equal(m.calls[0]!.body.kind, "service");
  assert.equal(m.calls[0]!.body.reply_to, DESK_REPLY_TO);
  assert.deepEqual(m.calls[0]!.body.attachments, attachments);
});

test("our own sender steps in only when nothing went out", async () => {
  for (const shared of [answer(400), answer(401), answer(429), answer(503), answer(200, { send: { status: "failed" } })]) {
    const m = mailers(shared);
    assert.equal((await sendResendText({ ...mail, fetchImpl: m.fetchImpl })).ok, true);
    assert.equal(m.who(), "shared,own");
  }
  for (const shared of [answer(500), answer(200, { send: { status: "unknown" } }), dead]) {
    const m = mailers(shared);
    assert.equal((await sendResendText({ ...mail, fetchImpl: m.fetchImpl })).ok, false);
    assert.equal(m.who(), "shared");
  }
});

test("a desk notice or gift receipt goes our own way whenever the service doesn't confirm", async () => {
  for (const shared of [answer(500), answer(200, { send: { status: "unknown" } }), dead]) {
    const m = mailers(shared);
    assert.equal((await sendResendText({ ...mail, mustArrive: true, fetchImpl: m.fetchImpl })).ok, true);
    assert.equal(m.who(), "shared,own");
  }
});

test("the 'not saved' alarm never depends on the shared service, which needs the same database", async () => {
  const m = mailers(answer(200, { send: { status: "sent" } }));
  await sendHardcodedOwnerEmail({ subject: "s", text: "t", apiKey: "re_test", logKind: "food", logLabel: "unsaved", fetchImpl: m.fetchImpl });
  assert.equal(m.who(), "own");
});

test("each sender name has its own key; any other name stays on our own sender", () => {
  assert.equal(sharedKeyFor(DEFAULT_DESK_FROM), "k-uug");
  assert.equal(sharedKeyFor(SANCTUARY_AVL_FROM), "k-avl");
  assert.equal(sharedKeyFor("United Under God <desk@emails.unitedundergod.org>"), "");
  assert.equal(sharedKeyFor(DEFAULT_DESK_FROM, {}), "");
});

test("links are clickable and nothing in the message becomes HTML", () => {
  const html = textToHtml("Open https://x.org/a?b=1&t=2. <b>Hi</b> (https://x.org/c)");
  assert.ok(html.includes('<a href="https://x.org/a?b=1&amp;t=2">https://x.org/a?b=1&amp;t=2</a>. &lt;b&gt;Hi&lt;/b&gt;'));
  assert.ok(html.includes('(<a href="https://x.org/c">https://x.org/c</a>)'));
});
