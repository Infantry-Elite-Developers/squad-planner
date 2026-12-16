import assert from "node:assert/strict";
import { test } from "node:test";
import { colors } from "../../src/colors.ts";

test("people in one room get different colors while there are enough of them", () => {
  let seed = 7;
  const id = () => {
    seed = (seed * 48271) % 2147483647;
    return `${seed}${seed % 977}`;
  };
  for (let room = 0; room < 300; room++) {
    const ids = Array.from({ length: 1 + (room % 8) }, id);
    assert.equal(new Set(colors(ids).values()).size, ids.length, ids.join());
  }
});

test("everyone in a room sees the same colors whatever order they joined in", () => {
  const ids = ["317212797878403084", "1", "998877", "42", "77"];
  assert.deepEqual(colors(ids), colors([...ids].reverse()));
});
