import test from "node:test";
import assert from "node:assert/strict";
import { transition, match, type Terms, type Profile } from "../src/shared.ts";
test("transitions enforce roles and revision cap", () => {
  assert.equal(transition("active", "approve", true, 1), null);
  assert.equal(transition("delivered", "approve", false, 1), null);
  assert.equal(transition("delivered", "revise", true, 0), null);
  assert.equal(transition("redelivered", "approve", true, 0), "completed");
});
test("quick eligibility requires area, availability and matching skill or category", () => {
  const t = {
    area: "Harare",
    skills: "portrait",
    category: "Photo",
    mode: "On-site",
    cents: 100,
    start: "now",
  } as Terms;
  const p = {
    area: "Harare,Mutare",
    skills: "Portrait",
    category: "Photo",
    mode: "Both",
    rate: 100,
  } as Profile;
  assert.equal(match(t, p, true).score, 100);
  assert.equal(match(t, p, false).eligible, false);
  assert.equal(match(t, { ...p, area: "Gweru" }, true).eligible, false);
  assert.equal(
    match(t, { ...p, category: "Design", skills: "art" }, true).eligible,
    false,
  );
});
