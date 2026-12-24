import assert from "node:assert/strict";
import { test } from "node:test";
import { band } from "../../src/shells.ts";

test("a share of shells turns into words a crew reads at a glance", () => {
  assert.equal(band(100, 100), "all");
  assert.equal(band(85, 100), "most");
  assert.equal(band(65, 100), "over-half");
  assert.equal(band(45, 100), "half");
  assert.equal(band(33, 100), "third");
  assert.equal(band(25, 100), "quarter");
  assert.equal(band(10, 100), "few");
  assert.equal(band(12, 32), "third");
});

test("a share under eight percent is noise and says nothing", () => {
  assert.equal(band(7, 100), null);
  assert.equal(band(2, 32), null);
  assert.equal(band(0, 100), null);
  assert.equal(band(0, 0), null);
});
