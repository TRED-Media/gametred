// Backend facade used by the UI. The game never touches rules or storage directly.
//  - LocalBackend:  runs the pure economy engine over localStorage (offline prototype, multi-account demo).
//  - RemoteBackend: REST skeleton for the company dashboard. NOT verified against a real server yet;
//                   the contract is documented in docs/DASHBOARD_INTEGRATION.md.
import { STAFF } from "./catalog.js";
import { checkIn, checkOut, assignTask, extendTask, submitTask, reviewTask, revokeTask, settleRevoke, sweepShifts, addShowcase, pinTask, removeShowcase, moveShowcase, postNews, removeNews, pinNews, votePoll, closePoll, markNewsRead, buy, equip, newDb, testGrant, addStaff, upgradeVehicle, gardenOf, plantSeed, waterPlot, harvestPlot, catchFish, EconomyError } from "./economy.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
// A save is only trusted if every staff account has the expected shape; otherwise we reseed instead of crashing.
function valid(db) {
  if (!isObj(db) || !isObj(db.users) || !Array.isArray(db.tasks) || !Array.isArray(db.ledger)) return false;
  return STAFF.every((s) => { const u = db.users[s.id];
    return isObj(u) && Number.isFinite(u.xp) && Number.isFinite(u.rc) && Array.isArray(u.inventory) && isObj(u.equipped) && isObj(u.equipped.home) && isObj(u.appearance); });
}
const clone = (x) => JSON.parse(JSON.stringify(x));

export class LocalBackend {
  constructor(defaults, key = "tred-world-db-v1") {
    this.key = key; this.mode = "local";
    this.db = this.#load(defaults);
  }
  #load(defaults) {
    try {
      const raw = JSON.parse(localStorage.getItem(this.key));
      if (valid(raw)) { if (!Array.isArray(raw.settlements)) raw.settlements = []; return raw; }
    } catch { /* corrupt: reseed */ }
    const db = newDb(defaults); testGrant(db, "thinh", Date.now()); return db;   // fresh local save: director starts with the test wallet
  }
  #save() { try { localStorage.setItem(this.key, JSON.stringify(this.db)); } catch { /* storage unavailable */ } }
  #run(fn) { const r = fn(this.db); this.#save(); return clone(r); }   // EconomyError propagates to the caller
  reset() { try { localStorage.removeItem(this.key); } catch { /* ignore */ } }

  #sweep() { if (sweepShifts(this.db, Date.now())) this.#save(); }   // forgotten shifts close themselves (22:00 VN / next day)
  async listUsers() { this.#sweep(); return clone(Object.values(this.db.users)); }
  async getUser(id) { this.#sweep(); return clone(this.db.users[id]); }
  async checkIn(uid, mode) { return this.#run((d) => checkIn(d, uid, mode, Date.now())); }
  async checkOut(uid) { return this.#run((d) => checkOut(d, uid, Date.now())); }
  async listTasks() { return clone(this.db.tasks); }
  async assignTask(by, input) { return this.#run((d) => assignTask(d, by, input, Date.now())); }
  async extendTask(by, id, due) { return this.#run((d) => extendTask(d, by, id, due, Date.now())); }
  async submitTask(uid, id, input) { return this.#run((d) => submitTask(d, uid, id, input, Date.now())); }
  async reviewTask(by, id, input) { return this.#run((d) => reviewTask(d, by, id, input, Date.now())); }
  async revokeTask(by, id, reason) { return this.#run((d) => revokeTask(d, by, id, reason, Date.now())); }
  async buy(uid, itemId) { return this.#run((d) => buy(d, uid, itemId, Date.now())); }
  async upgradeVehicle(uid, line) { return this.#run((d) => upgradeVehicle(d, uid, line, Date.now())); }
  async equip(uid, slot, itemId) { return this.#run((d) => equip(d, uid, slot, itemId)); }
  async addStaff(by, input) { return this.#run((d) => addStaff(d, by, input, Date.now())); }
  async testGrant(uid) { return this.#run((d) => testGrant(d, uid, Date.now())); }
  async ledger(uid) { return clone(this.db.ledger.filter((e) => e.uid === uid)).reverse(); }
  async ledgerAll() { return clone(this.db.ledger).reverse(); }                      // managers' overview
  async settlements() { return clone(this.db.settlements || []).reverse(); }
  async listShowcase() { return clone(this.db.showcase || []); }
  async addShowcase(by, input) { return this.#run((d) => addShowcase(d, by, input, Date.now())); }
  async pinTask(by, taskId, input) { return this.#run((d) => pinTask(d, by, taskId, input, Date.now())); }
  async removeShowcase(by, id) { return this.#run((d) => removeShowcase(d, by, id)); }
  async moveShowcase(by, id, dir) { return this.#run((d) => moveShowcase(d, by, id, dir)); }
  async settleRevoke(by, id, action, note) { return this.#run((d) => settleRevoke(d, by, id, action, note, Date.now())); }
  async garden(uid) { return this.#run((d) => gardenOf(d.users[uid])); }
  async plantSeed(uid, plot, seedId) { return this.#run((d) => plantSeed(d, uid, plot, seedId, Date.now())); }
  async waterPlot(uid, plot) { return this.#run((d) => waterPlot(d, uid, plot, Date.now())); }
  async harvestPlot(uid, plot) { return this.#run((d) => harvestPlot(d, uid, plot, Date.now())); }
  async catchFish(uid) { return this.#run((d) => catchFish(d, uid, Date.now())); }
  async listNews() { return clone(this.db.news || []); }
  async postNews(by, input) { return this.#run((d) => postNews(d, by, input, Date.now())); }
  async removeNews(by, id) { return this.#run((d) => removeNews(d, by, id)); }
  async pinNews(by, id, pinned) { return this.#run((d) => pinNews(d, by, id, pinned)); }
  async votePoll(uid, id, option) { return this.#run((d) => votePoll(d, uid, id, option, Date.now())); }
  async closePoll(by, id) { return this.#run((d) => closePoll(d, by, id)); }
  async markNewsRead(uid) { return this.#run((d) => markNewsRead(d, uid)); }
}

// Same method names; every call is one authenticated HTTP request. The server must re-run the rules
// in src/economy.js (it is plain ESM with no DOM) and derive the actor from the session, not from the body.
const GET_TTL = 1500;
export class RemoteBackend {
  constructor({ baseUrl, getToken }) { this.base = baseUrl.replace(/\/$/, ""); this.getToken = getToken; this.mode = "remote"; }
  #cache = new Map();   // GET path -> { t, p }: shares identical reads made within GET_TTL ms (panels and refresh ask for the same lists)
  async #req(method, path, body) {
    const res = await fetch(this.base + path, {
      method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${await this.getToken()}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new EconomyError(data.error || `HTTP ${res.status}`);
    return data;
  }
  #get(path) {
    const hit = this.#cache.get(path), now = Date.now();
    if (hit && now - hit.t < GET_TTL) return hit.p.then(clone);
    const p = this.#req("GET", path);
    this.#cache.set(path, { t: now, p });
    p.catch(() => { if (this.#cache.get(path)?.p === p) this.#cache.delete(path); });
    return p.then(clone);
  }
  #write(method, path, body) { this.#cache.clear(); return this.#req(method, path, body).finally(() => this.#cache.clear()); }
  me() { return this.#req("GET", "/me"); }
  createCharacter(input) { return this.#write("POST", "/character", input); }
  chatList(room, since) { return this.#req("GET", `/chat/${encodeURIComponent(room)}?since=${Number(since) || 0}`); }
  chatSend(room, text) { return this.#write("POST", `/chat/${encodeURIComponent(room)}`, { text }); }
  adminGrant(targetId, amount) { return this.#write("POST", "/admin/grant", { targetId, amount }); }
  accounts() { return this.#get("/accounts"); }
  decideAccount(userId, action, claimId) { return this.#write("POST", `/accounts/${encodeURIComponent(userId)}`, { action, claimId }); }
  listUsers() { return this.#get("/users"); }
  getUser(id) { return this.#get(`/users/${encodeURIComponent(id)}`); }
  checkIn(uid, mode) { return this.#write("POST", "/shifts/check-in", { mode }); }
  checkOut(uid) { return this.#write("POST", "/shifts/check-out", {}); }
  listTasks() { return this.#get("/tasks"); }
  assignTask(by, input) { return this.#write("POST", "/tasks", input); }
  extendTask(by, id, due) { return this.#write("POST", `/tasks/${id}/extend`, { due }); }
  submitTask(uid, id, input) { return this.#write("POST", `/tasks/${id}/submit`, input); }
  reviewTask(by, id, input) { return this.#write("POST", `/tasks/${id}/review`, input); }
  revokeTask(by, id, reason) { return this.#write("POST", `/tasks/${id}/revoke`, { reason }); }
  buy(uid, itemId) { return this.#write("POST", "/shop/buy", { itemId }); }
  equip(uid, slot, itemId) { return this.#write("POST", "/equip", { slot, itemId }); }
  upgradeVehicle(uid, line) { return this.#write("POST", "/vehicles/upgrade", { line }); }
  ledger(uid) { return this.#get(`/users/${encodeURIComponent(uid)}/ledger`); }
  ledgerAll() { return this.#get("/ledger"); }
  settlements() { return this.#get("/settlements"); }
  listShowcase() { return this.#get("/showcase"); }
  addShowcase(by, input) { return this.#write("POST", "/showcase", input); }
  pinTask(by, taskId, input) { return this.#write("POST", `/showcase/pin/${encodeURIComponent(taskId)}`, input || {}); }
  removeShowcase(by, id) { return this.#write("DELETE", `/showcase/${encodeURIComponent(id)}`); }
  moveShowcase(by, id, dir) { return this.#write("POST", `/showcase/${encodeURIComponent(id)}/move`, { dir }); }
  settleRevoke(by, id, action, note) { return this.#write("POST", `/settlements/${encodeURIComponent(id)}`, { action, note }); }
  garden(uid) { return this.#get(`/users/${encodeURIComponent(uid)}/garden`); }
  plantSeed(uid, plot, seedId) { return this.#write("POST", "/garden/plant", { plot, seedId }); }
  waterPlot(uid, plot) { return this.#write("POST", "/garden/water", { plot }); }
  harvestPlot(uid, plot) { return this.#write("POST", "/garden/harvest", { plot }); }
  catchFish(uid) { return this.#write("POST", "/garden/fish", {}); }
  listNews() { return this.#get("/news"); }
  postNews(by, input) { return this.#write("POST", "/news", input); }
  removeNews(by, id) { return this.#write("DELETE", `/news/${encodeURIComponent(id)}`); }
  pinNews(by, id, pinned) { return this.#write("POST", `/news/${encodeURIComponent(id)}/pin`, { pinned }); }
  votePoll(uid, id, option) { return this.#write("POST", `/news/${encodeURIComponent(id)}/vote`, { option }); }
  closePoll(by, id) { return this.#write("POST", `/news/${encodeURIComponent(id)}/close`, {}); }
  markNewsRead(uid) { return this.#write("POST", "/news/read", {}); }
}

// Choose backend from window.TRED_CONFIG = { backend: "remote", baseUrl, getToken } (set by the dashboard host page).
export function createBackend(defaults) {
  const cfg = globalThis.TRED_CONFIG;
  if (cfg && cfg.backend === "remote" && cfg.baseUrl && typeof cfg.getToken === "function") return new RemoteBackend(cfg);
  return new LocalBackend(defaults);
}
