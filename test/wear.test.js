import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ACTORS, wearShift } from "../src/actors.js";

const read = (f) => JSON.parse(readFileSync(new URL("../assets/v2/wear/" + f, import.meta.url)));
const table = read("offsets.json"), layout = read("layout.json");
const FRAMES = 8;

test("offsets.json covers every actor, anchor, frame and layer", () => {
  for (const a of ACTORS) for (const key of ["head", "torso"]) assert.equal(table.actors[a][key].length, FRAMES, `${a}.${key}`);
  for (const id of Object.keys(layout)) assert.equal(table.layers[id].length, FRAMES, id);
});

test("wear never drifts sideways between frames and stays within a few pixels of the layout", () => {
  for (const a of ACTORS) for (const id of Object.keys(layout)) {
    const layer = id.split("_")[0], shifts = Array.from({ length: FRAMES }, (_, k) => wearShift(table, a, layer, id, k));
    assert.equal(new Set(shifts.map((s) => s[0])).size, 1, `${a} ${id}: x changes between frames`);
    const [fx, fy] = table.fit[id] || [0, 0];   // the hand-set nudge is not measurement error
    for (const [dx, dy] of shifts) assert.ok(Math.abs(dx - fx) <= 8 && Math.abs(dy - fy) <= 8, `${a} ${id}: shift ${dx},${dy} too large`);
  }
});

test("the reference actor wears every layer exactly where the layout puts it on frame 0", () => {
  for (const id of Object.keys(layout)) {
    const fit = table.fit[id] || [0, 0];
    assert.deepEqual(wearShift(table, table.ref, id.split("_")[0], id, 0), fit, id);
  }
});

test("unknown actor falls back to no shift", () => assert.deepEqual(wearShift(table, "nobody", "hat", "hat_1", 0), [0, 0]));
