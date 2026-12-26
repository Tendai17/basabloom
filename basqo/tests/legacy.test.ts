import test from "node:test";
import assert from "node:assert/strict";
import { inspect } from "../db/legacy-check.ts";
test("legacy reconciliation is repeatable, flags orphans and emits only counts", () => {
  const sample = {
    users: [
      {
        id: "u",
        doc: { _id: "u", email: "sample@example.org", password: "$2b$" },
      },
    ],
    orders: [],
    listings: [],
    messages: [],
    reports: [],
    notices: [],
    audit: [],
    files: [{ id: "f", owner: "missing", data: Buffer.from("photo") }],
    sessions: [],
  };
  const report = inspect(sample);
  assert.equal(report.conflicts, 1);
  assert.equal(report.checksummed, 1);
  assert.deepEqual(report, inspect(sample));
  assert.ok(!JSON.stringify(report).includes("sample@"));
});
