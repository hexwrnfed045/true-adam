import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultApplicationFilters, filterApplications } from "../src/lib/application-ui.ts";

const submissions = [
  { reference: "first", createdAt: "2026-12-04T18:59:00.000Z", type: "model", status: "accepted" },
  { reference: "second", createdAt: "2026-12-04T19:00:00.000Z", type: "model", status: "submitted" },
  { reference: "third", createdAt: "2026-12-06T12:00:00.000Z", type: "course", status: "submitted" },
];

test("application date filters use Kazakhstan days and include both endpoints", () => {
  const filtered = filterApplications(submissions, { ...defaultApplicationFilters, createdFrom: "2026-12-05", createdUntil: "2026-12-05" });
  assert.deepEqual(filtered.map(({ reference }) => reference), ["second"]);
});

test("date and type filters work together and reversed dates return no requests", () => {
  const filtered = filterApplications(submissions, { ...defaultApplicationFilters, createdFrom: "2026-12-05", type: "model" });
  assert.deepEqual(filtered.map(({ reference }) => reference), ["second"]);
  assert.deepEqual(filterApplications(submissions, {
    ...defaultApplicationFilters, createdFrom: "2026-12-06", createdUntil: "2026-12-04",
  }), []);
});
