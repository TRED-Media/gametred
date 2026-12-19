// Room chat. One channel per map. Offline build: the log is kept in localStorage and mirrored to other tabs of the same
// browser (BroadcastChannel + storage event). Online build: useRemote(backend) switches to the server (chatSend / chatList),
// messages are fetched by polling the current room, so players on other devices see each other.
// Text is always inserted with textContent.
export const CHAT_KEY = "tred-world-chat-v1";
export const MAX_LEN = 80, PER_ROOM = 50, MIN_GAP_MS = 800;

export const cleanText = (s) => String(s ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_LEN);

// Pure: returns the log after adding msg, keeping the newest PER_ROOM messages of every room.
export function appendMessage(log, msg) {
  const next = [...log, msg], count = {};
  const out = [];
  for (let i = next.length - 1; i >= 0; i--) { const r = next[i].room; count[r] = (count[r] || 0) + 1; if (count[r] <= PER_ROOM) out.unshift(next[i]); }
  return out;
}
export const roomLog = (log, room, n = 5) => log.filter((m) => m.room === room).slice(-n);
const valid = (m) => m && typeof m === "object" && typeof m.room === "string" && typeof m.uid === "string" && typeof m.name === "string" && typeof m.text === "string" && Number.isFinite(m.t);

export class Chat {
  constructor(onChange, storage = globalThis.localStorage) {
    this.storage = storage; this.onChange = onChange; this.last = 0; this.log = this.#read();
    try { this.bc = new BroadcastChannel(CHAT_KEY); this.bc.onmessage = () => this.#sync(); this.bc.unref?.(); } catch { this.bc = null; }
    globalThis.addEventListener?.("storage", (e) => { if (e.key === CHAT_KEY) this.#sync(); });
  }
  // Online build: the server is the source of truth, nothing is stored in localStorage.
  useRemote(backend) { this.remote = backend; this.seen = {}; this.log = []; }
  // Fetch messages newer than the last one seen in this room (call on room change and on a timer). Errors are ignored: next poll retries.
  async poll(room) {
    if (!this.remote || !room) return;
    try {
      const rows = await this.remote.chatList(room, this.seen[room] || 0);
      const known = new Set(this.log.map((m) => m.id)), fresh = (Array.isArray(rows) ? rows : []).filter((m) => valid(m) && !known.has(m.id));
      if (!fresh.length) return;
      for (const m of fresh) { this.log = appendMessage(this.log, m); this.seen[room] = Math.max(this.seen[room] || 0, m.t); }
      this.onChange(this.log);
    } catch { /* offline or rate limited */ }
  }
  #read() { try { const a = JSON.parse(this.storage.getItem(CHAT_KEY)); return Array.isArray(a) ? a.filter(valid) : []; } catch { return []; } }
  #sync() { this.log = this.#read(); this.onChange(this.log); }
  // returns the stored message, or null when empty / sent too fast
  send(room, user, text, now = Date.now()) {
    const t = cleanText(text);
    if (!t || !room || now - this.last < MIN_GAP_MS) return null;
    this.last = now;
    if (this.remote) {   // the server stamps and stores it; our own line shows up on the next poll
      this.remote.chatSend(room, t).then(() => this.poll(room)).catch(() => {});
      return { room, uid: user.id, name: String(user.name).slice(0, 24), text: t, t: now };
    }
    const msg = { id: now.toString(36) + Math.random().toString(36).slice(2, 6), room, uid: user.id, name: String(user.name).slice(0, 24), text: t, t: now };
    this.log = appendMessage(this.#read(), msg);   // re-read first so another tab's messages are not lost
    try { this.storage.setItem(CHAT_KEY, JSON.stringify(this.log)); } catch { /* storage full or unavailable: still shown this session */ }
    this.bc?.postMessage(1); this.onChange(this.log);
    return msg;
  }
}
