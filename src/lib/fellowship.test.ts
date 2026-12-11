import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { Sql } from "./db.ts";
import {
  DEFAULT_FELLOWSHIP_THRESHOLD,
  addFellowshipInterest,
  areaFor,
  cleanFellowshipInput,
  fellowshipThreshold,
  listFellowshipAreas,
  markAreaStarted,
  meetupEmail,
  type FellowshipInput,
  type ThresholdNotice,
} from "./fellowship.ts";

function toSql(pg: PGlite): Sql {
  const run = async <T>(text: string, params: unknown[]): Promise<T[]> =>
    (await pg.query<T>(text, params)).rows;
  const sql = (async <T = Record<string, unknown>>(
    strings: TemplateStringsArray,
    ...values: unknown[]
  ): Promise<T[]> => {
    let text = strings[0] ?? "";
    for (let i = 0; i < values.length; i += 1) text += `$${i + 1}${strings[i + 1] ?? ""}`;
    return run<T>(text, values);
  }) as Sql;
  sql.query = (text, params = []) => run(text, params);
  return sql;
}

async function fresh() {
  const pg = new PGlite();
  await pg.waitReady;
  for (const file of ["0011_church_membership.sql", "0022_meetup_kinds.sql"]) {
    await pg.exec(readFileSync(new URL(`../../migrations/${file}`, import.meta.url), "utf8"));
  }
  return toSql(pg);
}

function pastor(n: number, over: Partial<FellowshipInput> = {}): FellowshipInput {
  return {
    name: `Pastor ${n}`,
    church: `Church ${n}`,
    email: `pastor${n}@church.example`,
    phone: "",
    city: "Vidalia",
    state: "GA",
    zip: "30474",
    preferredDay: "Tuesday",
    preferredTime: "Morning (8–11)",
    ...over,
  };
}

function clean(input: FellowshipInput) {
  const out = cleanFellowshipInput(input);
  assert.ok(!("error" in out), JSON.stringify(out));
  return out;
}

test("pastors group by ZIP3 when a ZIP is given, else by city and state", () => {
  assert.deepEqual(areaFor({ city: "Vidalia", state: "GA", zip: "30474" }), { key: "zip3:304", label: "ZIP 304xx" });
  assert.equal(areaFor({ city: "Lyons", state: "GA", zip: "30436-1234" })?.key, "zip3:304");
  assert.deepEqual(areaFor({ city: " savannah ", state: "ga", zip: "" }), {
    key: "city:savannah-ga",
    label: "Savannah, GA",
  });
  assert.equal(areaFor({ city: "Savannah", state: "GA", zip: "314" })?.key, "city:savannah-ga");
  assert.equal(areaFor({ city: "", state: "GA", zip: "" }), null);
});

test("an area or a way to reach the pastor is required", () => {
  assert.deepEqual(cleanFellowshipInput(pastor(1, { zip: "", city: "" })), {
    error: "Please give a ZIP code, or your city and state.",
  });
  assert.deepEqual(cleanFellowshipInput(pastor(1, { email: "", phone: "" })), {
    error: "An email or phone lets us reach you.",
  });
  assert.deepEqual(cleanFellowshipInput(pastor(1, { name: " " })), { error: "Please give your name." });
});

test("the threshold defaults to 2 (owner: even one-on-one) and is configurable", () => {
  assert.equal(fellowshipThreshold({}), DEFAULT_FELLOWSHIP_THRESHOLD);
  assert.equal(DEFAULT_FELLOWSHIP_THRESHOLD, 2);
  assert.equal(fellowshipThreshold({ FELLOWSHIP_THRESHOLD: "3" }), 3);
  assert.equal(fellowshipThreshold({ FELLOWSHIP_THRESHOLD: "1" }), 2);
  assert.equal(fellowshipThreshold({ FELLOWSHIP_THRESHOLD: "lots" }), 2);
});

test("the owner is emailed once, when an area first reaches the threshold", async () => {
  const sql = await fresh();
  const sent: ThresholdNotice[] = [];
  const notifyOwner = async (notice: ThresholdNotice) => {
    sent.push(notice);
  };
  const opts = { userId: null, isMember: false, threshold: 5, notifyOwner };

  for (let n = 1; n <= 4; n += 1) await addFellowshipInterest(sql, clean(pastor(n)), opts);
  // The same pastor twice is still one pastor.
  await addFellowshipInterest(sql, clean(pastor(4, { name: "Pastor Four again" })), opts);
  // Another area does not count toward this one.
  await addFellowshipInterest(sql, clean(pastor(99, { zip: "31401", city: "Savannah" })), opts);
  assert.equal(sent.length, 0);

  const fifth = await addFellowshipInterest(sql, clean(pastor(5)), { ...opts, isMember: true });
  assert.equal(fifth.count, 5);
  assert.equal(fifth.notified, true);
  assert.equal(sent.length, 1);
  assert.match(sent[0].subject, /5 pastors near ZIP 304xx/);
  assert.match(sent[0].text, /pastor5@church\.example/);
  assert.match(sent[0].text, /\/admin\/fellowship/);

  // The sixth and seventh do not email again.
  await addFellowshipInterest(sql, clean(pastor(6)), opts);
  await addFellowshipInterest(sql, clean(pastor(7)), opts);
  assert.equal(sent.length, 1);

  const areas = await listFellowshipAreas(sql, 5);
  const area = areas.find((a) => a.key === "zip3:304");
  assert.equal(area?.count, 7);
  assert.equal(area?.members, 1);
  assert.equal(area?.ready, true);
  assert.ok(area?.notifiedAt);
  assert.equal(areas.find((a) => a.key === "zip3:314")?.ready, false);
});

test("two sign-ups that reach the threshold together still send one email", async () => {
  const sql = await fresh();
  let sent = 0;
  const opts = { userId: null, isMember: false, threshold: 2, notifyOwner: async () => void (sent += 1) };
  await Promise.all([
    addFellowshipInterest(sql, clean(pastor(1)), opts),
    addFellowshipInterest(sql, clean(pastor(2)), opts),
    addFellowshipInterest(sql, clean(pastor(3)), opts),
  ]);
  assert.equal(sent, 1);
});

test("the owner marks a group started with a place and time, and the email says them", async () => {
  const sql = await fresh();
  const opts = { userId: null, isMember: false, threshold: 5, notifyOwner: async () => undefined };
  await addFellowshipInterest(sql, clean(pastor(1)), opts);
  assert.equal(await markAreaStarted(sql, "zip3:304", { place: "", time: "Tuesdays" }), false);
  assert.equal(await markAreaStarted(sql, "zip3:999", { place: "Cafe", time: "Tuesdays" }), false);
  assert.equal(
    await markAreaStarted(sql, "zip3:304", { place: "Daily Grind, 101 Main St", time: "Tuesdays at 7:30 a.m." }),
    true,
  );
  const [area] = await listFellowshipAreas(sql, 5);
  assert.equal(area.status, "started");
  const mail = meetupEmail(area, "Parking is behind the building.");
  assert.match(mail.text, /Where: Daily Grind, 101 Main St/);
  assert.match(mail.text, /When: Tuesdays at 7:30 a\.m\./);
  assert.match(mail.text, /Parking is behind the building\./);
});

test("each meetup gathers its own groups, and two people near each other start one", async () => {
  const sql = await fresh();
  const sent: ThresholdNotice[] = [];
  const opts = {
    userId: null,
    isMember: false,
    threshold: DEFAULT_FELLOWSHIP_THRESHOLD,
    notifyOwner: async (notice: ThresholdNotice) => {
      sent.push(notice);
    },
  };
  assert.deepEqual(cleanFellowshipInput(pastor(1, { kind: "book-club" })), { error: "Choose a kind of meetup." });

  // Pastor coffee keeps its plain area key; other meetups are keyed by kind.
  const pastorCoffee = clean(pastor(1));
  assert.equal(pastorCoffee.area.key, "zip3:304");
  const coffee = clean(pastor(2, { kind: "coffee", about: "Fishing and the book of Acts" }));
  assert.equal(coffee.area.key, "coffee|zip3:304");
  assert.equal(coffee.area.label, "ZIP 304xx (Coffee & connect)");

  await addFellowshipInterest(sql, pastorCoffee, opts);
  await addFellowshipInterest(sql, coffee, opts);
  // One pastor and one coffee sign-up are two different groups of one: nothing yet.
  assert.equal(sent.length, 0);

  const second = await addFellowshipInterest(
    sql,
    clean(pastor(3, { kind: "coffee", about: "Raising teenagers" })),
    opts,
  );
  assert.equal(second.notified, true);
  assert.equal(sent.length, 1);
  assert.match(sent[0].subject, /^Coffee & connect: 2 people near ZIP 304xx/);
  assert.match(sent[0].text, /Enjoys: Fishing and the book of Acts/);
  assert.match(sent[0].text, /Enjoys: Raising teenagers/);

  const areas = await listFellowshipAreas(sql, DEFAULT_FELLOWSHIP_THRESHOLD);
  assert.equal(areas.find((a) => a.key === "coffee|zip3:304")?.kind, "coffee");
  assert.equal(areas.find((a) => a.key === "zip3:304")?.kind, "pastor-coffee");
});

test("the group email names the meetup, and a one-on-one says it is the two of you", async () => {
  const oneOnOne = meetupEmail(
    { key: "one-on-one|zip3:304", label: "ZIP 304xx (One-on-one)", meetingPlace: "Daily Grind", meetingTime: "Tue 8am" },
    "",
  );
  assert.equal(oneOnOne.subject, "One-on-one near ZIP 304xx: Tue 8am");
  assert.match(oneOnOne.text, /set a time for the two of you/);
  assert.match(oneOnOne.text, /\/meetups/);
  assert.doesNotMatch(oneOnOne.text, /Pastor/);

  const serve = meetupEmail(
    { key: "serve|city:lyons-ga", label: "Lyons, GA (Serve day)", meetingPlace: "Lyons park", meetingTime: "Sat 9am" },
    "Bring gloves.",
  );
  assert.match(serve.subject, /^Serve day near Lyons, GA/);
  assert.match(serve.text, /serve day is on/);
  assert.match(serve.text, /Bring gloves\./);

  // Pastor coffee keeps its own email.
  const pastorMail = meetupEmail({ key: "zip3:304", label: "ZIP 304xx", meetingPlace: "Cafe", meetingTime: "Tue" }, "");
  assert.match(pastorMail.text, /^Pastor,/);
});

test("one-on-one sign-ups are paired off two at a time", async () => {
  const sql = await fresh();
  const sent: ThresholdNotice[] = [];
  const opts = {
    userId: null,
    isMember: false,
    threshold: DEFAULT_FELLOWSHIP_THRESHOLD,
    notifyOwner: async (notice: ThresholdNotice) => {
      sent.push(notice);
    },
  };
  const keys: string[] = [];
  for (let n = 1; n <= 5; n += 1) {
    const out = await addFellowshipInterest(sql, clean(pastor(n, { kind: "one-on-one" })), opts);
    keys.push(out.areaKey);
  }
  assert.deepEqual(keys, [
    "one-on-one|zip3:304#1",
    "one-on-one|zip3:304#1",
    "one-on-one|zip3:304#2",
    "one-on-one|zip3:304#2",
    "one-on-one|zip3:304#3",
  ]);
  // Two full pairs, two notices; the fifth person waits for a partner.
  assert.equal(sent.length, 2);
  assert.match(sent[0].subject, /^One-on-one: 2 people near ZIP 304xx \(One-on-one #1\)/);

  // Signing up again keeps a person in their own pair.
  const again = await addFellowshipInterest(sql, clean(pastor(5, { kind: "one-on-one", name: "Pastor Five again" })), opts);
  assert.equal(again.areaKey, "one-on-one|zip3:304#3");

  // A sixth person completes pair #3; a started pair takes no one new.
  await markAreaStarted(sql, "one-on-one|zip3:304#3", { place: "Cafe", time: "Tue" });
  const seventh = await addFellowshipInterest(sql, clean(pastor(7, { kind: "one-on-one" })), opts);
  assert.equal(seventh.areaKey, "one-on-one|zip3:304#4");

  const areas = await listFellowshipAreas(sql, DEFAULT_FELLOWSHIP_THRESHOLD);
  for (const area of areas.filter((a) => a.kind === "one-on-one")) {
    assert.ok(area.count <= 2, `${area.key} has ${area.count}`);
  }
  const mail = meetupEmail({ ...areas.find((a) => a.key === "one-on-one|zip3:304#1")!, meetingPlace: "Cafe", meetingTime: "Tue" }, "");
  assert.equal(mail.subject, "One-on-one near ZIP 304xx: Tue");
});
