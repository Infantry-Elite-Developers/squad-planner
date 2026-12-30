import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BRIDGE,
  DEEP_UNKNOWN,
  decodeGround,
  encodeGround,
  FENCE,
  KINDS,
  type Ground,
} from "../../src/map/ground.ts";

const small: Ground = {
  step: 2,
  cols: 3,
  rows: 2,
  kind: Uint8Array.from([
    KINDS.indexOf("asphalt"),
    KINDS.indexOf("grass") | FENCE,
    KINDS.indexOf("asphalt") | BRIDGE,
    0,
    KINDS.indexOf("sand"),
    KINDS.indexOf("dirtgravel"),
  ]),
  depth: Uint8Array.from([0, 0, 0, DEEP_UNKNOWN, 7, 0]),
  gap: Uint8Array.from([255, 3, 40, 0, 12, 90]),
};
const bytes = (ground: Ground) => encodeGround(ground).slice().buffer;

test("ground grid survives a round trip", () => {
  assert.equal(KINDS[0], "");
  assert.ok(KINDS.length <= 64);
  assert.deepEqual(decodeGround(bytes(small)), small);
});

test("a truncated ground file is rejected", () => {
  assert.equal(decodeGround(bytes(small).slice(0, -1)), null);
  assert.equal(decodeGround(bytes({ ...small, step: 0 })), null);
  assert.equal(decodeGround(new ArrayBuffer(4)), null);
});
