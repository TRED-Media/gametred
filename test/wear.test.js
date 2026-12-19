// Art V5: every actor and wear strip must use the shared 192x224 cell so layers stack at (0,0) with no offsets.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ACTORS, CELL, WEAR_FRAMES, layerFrame, SIT } from "../src/actors.js";

const size = (rel) => {
  const b = readFileSync(new URL("../assets/v5/" + rel, import.meta.url));
  assert.equal(b.toString("ascii", 12, 16), "IHDR", rel);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

test("actor strips: 6 poses of one shared cell, plus a tee mask of the same size", () => {
  for (const a of ACTORS) for (const f of [`actors/${a}.png`, `actors/${a}_tee.png`]) assert.deepEqual(size(f), [CELL.w * 6, CELL.h], f);
});

test("wear strips: frame count per layer, same cell as the body", () => {
  for (let n = 1; n <= 5; n++) {
    for (const [layer, k] of Object.entries(WEAR_FRAMES)) assert.deepEqual(size(`wear/${layer}_${n}.png`), [CELL.w * k, CELL.h], `${layer}_${n}`);
    assert.deepEqual(size(`wear/hat_${n}_back.png`), [CELL.w, CELL.h], `hat_${n}_back`);
  }
});

test("seated pose hides glasses and shoes and uses the back view of hats", () => {
  const w = (layer) => ({ layer, frames: WEAR_FRAMES[layer], file: `x/${layer}_1` });
  assert.equal(layerFrame(w("glasses"), SIT), null);
  assert.equal(layerFrame(w("shoes"), SIT), null);
  assert.deepEqual(layerFrame(w("hat"), SIT), { file: "x/hat_1_back", f: 0 });
  assert.deepEqual(layerFrame(w("shirt"), SIT), { file: "x/shirt_1", f: SIT });
  assert.deepEqual(layerFrame(w("hat"), 3), { file: "x/hat_1", f: 0 });
});

test("badge-free bodies for CTV and guest match the normal strip size", () => {
  for (const a of ["ctv", "khach"]) assert.deepEqual(size(`actors/${a}_nb.png`), [CELL.w * 6, CELL.h], a);
});
