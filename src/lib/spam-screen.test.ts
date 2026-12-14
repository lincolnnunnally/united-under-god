import assert from "node:assert/strict";
import test from "node:test";
import { screenSubmission } from "./spam-screen.ts";

test("the two spam sign-ups we received are flagged", () => {
  const swim = screenSubmission({
    name: "Dyan Wedel",
    message:
      "Hi again :) Long time no talk! Random, but I recently found out about these tan through swimsuits. Great if you've got a spring break trip coming up, so have a look over here: https://tanthroughswim.store Take care!",
  });
  assert.equal(swim.spam, true);
  const pitch = screenSubmission({
    name: "Fiona Welch",
    message:
      "Hi, I was looking into facilities in Conyers and wanted to ask a quick question. Are you satisfied with your current cleaning arrangements? We work with religious facilities.",
  });
  assert.equal(pitch.spam, true);
});

test("real people are not flagged", () => {
  for (const message of [
    "",
    "I can help on Saturdays with lifting. I have a truck.",
    "Our church is at https://firstbaptistvidalia.org and we have a couch to give.",
    "Quick question: do you take baby clothes?",
    "Check out our food pantry hours, we'd love to partner.",
    "Church Room Planner answers: - Worship style: Traditional - Seats: 150 to 300",
  ]) {
    assert.equal(screenSubmission({ name: "Ann Smith", message }).spam, false, message);
  }
});

test("a link in the name, or several links, is flagged", () => {
  assert.equal(screenSubmission({ name: "Best deals www.cheap.shop", message: "" }).spam, true);
  assert.equal(screenSubmission({ name: "Ann", message: "see https://a.example and https://b.example" }).spam, true);
});
