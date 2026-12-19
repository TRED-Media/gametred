// Art V5: every actor and wear strip must use the shared 192x224 cell so layers stack at (0,0) with no offsets.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ACTORS, NEW_LOOKS, CELL, WEAR_FRAMES, layerFrame, SIT } from "../src/actors.js";

const size = (rel) => {
  const b = readFileSync(new URL("../assets/v5/" + rel, import.meta.url));
  assert.equal(b.toString("ascii", 12, 16), "IHDR", rel);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

test("actor strips: 6 poses of one shared cell", () => {
  for (const a of [...ACTORS, ...NEW_LOOKS]) assert.deepEqual(size(`actors/${a}.png`), [CELL.w * 6, CELL.h], a);
});

test("wear strips: frame count per layer, same cell as the body", () => {
  for (let n = 1; n <= 5; n++) {
    for (const [layer, k] of Object.entries(WEAR_FRAMES)) {
      if (layer === "pants" && n < 4) continue;   // only the long trousers of tiers 4 and 5 exist
      assert.deepEqual(size(`wear/${layer}_${n}.png`), [CELL.w * k, CELL.h], `${layer}_${n}`);
    }
  }
});

test("seated-sideways art: body per skin tone and 5 shirts / shoes, 2 trousers, in the shared cell", () => {
  for (const s of ["default", "thinh"]) assert.deepEqual(size(`sit/body_${s}.png`), [CELL.w, CELL.h], s);
  assert.deepEqual(size("sit/shirt.png"), [CELL.w * 5, CELL.h]);
  assert.deepEqual(size("sit/shoes.png"), [CELL.w * 5, CELL.h]);
  assert.deepEqual(size("sit/pants.png"), [CELL.w * 2, CELL.h]);
});

test("desk pose hides glasses, shoes and trousers and uses the back view (cell 2) of hats", () => {
  const w = (layer) => ({ layer, frames: WEAR_FRAMES[layer], file: `x/${layer}_1` });
  assert.equal(layerFrame(w("glasses"), SIT), null);
  assert.equal(layerFrame(w("shoes"), SIT), null);
  assert.equal(layerFrame(w("pants"), SIT), null);
  assert.deepEqual(layerFrame(w("hat2"), SIT), { file: "x/hat2_1", f: 2 });
  assert.deepEqual(layerFrame(w("shirt"), SIT), { file: "x/shirt_1", f: SIT });
  assert.deepEqual(layerFrame(w("hat2"), 3), { file: "x/hat2_1", f: 1 });
});

test("badge-free bodies for CTV and guest match the normal strip size", () => {
  for (const a of ["ctv", "khach"]) assert.deepEqual(size(`actors/${a}_nb.png`), [CELL.w * 6, CELL.h], a);
});
