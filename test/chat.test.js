import test from "node:test";
import assert from "node:assert/strict";
import { Chat, cleanText, appendMessage, roomLog, MAX_LEN, PER_ROOM, MIN_GAP_MS } from "../src/chat.js";

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const u = { id: "thinh", name: "Thịnh" };

test("cleanText strips control chars, collapses spaces, caps length", () => {
  assert.equal(cleanText("  hi\n\tthere\u0000  "), "hi there");
  assert.equal(cleanText("x".repeat(500)).length, MAX_LEN);
  assert.equal(cleanText(null), "");
});
test("send works in any room, rejects empty and too-fast messages", () => {
  const c = new Chat(() => {}, mem());
  for (const room of ["office", "street", "cafe", "house", "garden"]) assert.ok(c.send(room, u, "alo", (c.last || 1000) + MIN_GAP_MS));
  assert.equal(c.send("cafe", u, "   ", 1e9), null);
  const t = c.last; assert.equal(c.send("cafe", u, "again", t + 10), null);
  assert.deepEqual(roomLog(c.log, "street").map((m) => m.text), ["alo"]);
});
test("each room keeps only its newest PER_ROOM messages", () => {
  let log = [];
  for (let i = 0; i < PER_ROOM + 5; i++) log = appendMessage(log, { id: "" + i, room: "a", uid: "x", name: "x", text: "" + i, t: i });
  log = appendMessage(log, { id: "b", room: "b", uid: "x", name: "x", text: "b", t: 999 });
  assert.equal(log.filter((m) => m.room === "a").length, PER_ROOM);
  assert.equal(log.filter((m) => m.room === "b").length, 1);
  assert.equal(log.find((m) => m.room === "a").text, "5");
});
test("a second Chat on the same storage sees the first one's messages and corrupt data is ignored", () => {
  const s = mem(); const a = new Chat(() => {}, s); a.send("hq", u, "hello", 5000);
  const b = new Chat(() => {}, s); assert.equal(b.log.length, 1);
  s.setItem("tred-world-chat-v1", "{bad"); assert.deepEqual(new Chat(() => {}, s).log, []);
});

test("remote mode: send posts to the server, poll merges new rows once and tracks the newest time", async () => {
  const sent = [], rows = [{ id: "1", room: "cafe", uid: "x", name: "X", text: "hi", t: 100 }];
  const remote = { chatSend: async (room, text) => { sent.push([room, text]); return { ok: true }; }, chatList: async (room, since) => rows.filter((m) => m.room === room && m.t > since) };
  const c = new Chat(() => {}, mem()); c.useRemote(remote);
  await c.poll("cafe"); await c.poll("cafe");
  assert.deepEqual(roomLog(c.log, "cafe").map((m) => m.text), ["hi"]);
  assert.ok(c.send("cafe", u, "  yo  ", 5000)); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(sent, [["cafe", "yo"]]);
  assert.equal(c.send("cafe", u, "fast", 5001), null);
  rows.push({ id: "2", room: "cafe", uid: "thinh", name: "Thịnh", text: "yo", t: 6000 }); await c.poll("cafe");
  assert.deepEqual(roomLog(c.log, "cafe").map((m) => m.text), ["hi", "yo"]);
});
