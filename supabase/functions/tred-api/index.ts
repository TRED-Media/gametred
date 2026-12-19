// T-RED World API (Supabase Edge Function). Runs the same rules as the game (economy.js is copied here by
// tools/sync_edge_function.sh). The actor is ALWAYS derived from the session, never from the request body.
import { createClient } from "jsr:@supabase/supabase-js@2";
import * as E from "./economy.js";
import * as C from "./catalog.js";
import * as P from "./progress.js";
const { STAFF, STARTER_CHARS } = C;

const ADMIN_EMAIL = "admin@tred.vn";   // only this signed-in account may top up RC
const sb = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS", "Access-Control-Max-Age": "86400" };
const ROOMS = ["office", "studio", "street", "cafe", "house", "garden", "shop", "warehouse"];
const MAX_BODY = 1_500_000;

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const clean = (s, n) => String(s ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

// Load the state row, run fn(db), and write back only if it changed (optimistic lock on `version`).
async function mutate(fn) {
  for (let i = 0; i < 5; i++) {
    const { data: row, error } = await sb.from("game_state").select("db,version").eq("id", 1).maybeSingle();
    if (error) throw error;
    if (!row) {
      const { error: e2 } = await sb.from("game_state").insert({ id: 1, db: E.newDb({}), version: 0 });
      if (e2 && e2.code !== "23505") throw e2;
      continue;
    }
    const db = row.db, before = JSON.stringify(db), result = await fn(db);
    if (JSON.stringify(db) === before) return result;
    const { data: upd, error: e3 } = await sb.from("game_state").update({ db, version: row.version + 1, updated_at: new Date().toISOString() }).eq("id", 1).eq("version", row.version).select("version");
    if (e3) throw e3;
    if (upd && upd.length) return result;
  }
  throw new HttpError(409, "Máy chủ đang bận, thử lại");
}

// A page load fires several requests with the same token within a second or two: reuse the verified session for a few
// seconds instead of repeating the auth round trip and the profile query on each one (profile edits show up within SESSION_TTL).
const SESSION_TTL = 5000, sessions = new Map();
async function session(req) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "Chưa đăng nhập");
  const hit = sessions.get(token);
  if (hit && Date.now() - hit.t < SESSION_TTL) return hit.p;
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) throw new HttpError(401, "Phiên đăng nhập hết hạn, hãy đăng nhập lại");
  const { data: p, error: e2 } = await sb.from("profiles").select("*").eq("user_id", data.user.id).maybeSingle();
  if (e2) throw e2;
  if (!p) throw new HttpError(403, "Tài khoản chưa có hồ sơ");
  const out = { ...p, authEmail: String(data.user.email ?? "").toLowerCase() };
  if (sessions.size > 200) sessions.clear();
  sessions.set(token, { t: Date.now(), p: out });
  return out;
}
const isAdmin = (p) => p.authEmail === ADMIN_EMAIL;
const player = (p) => {
  if (p.status !== "approved") throw new HttpError(403, p.status === "rejected" ? "Tài khoản đã bị từ chối" : "Tài khoản đang chờ Giám đốc duyệt");
  if (!p.staff_id) throw new HttpError(403, "Bạn chưa tạo nhân vật");
  return p.staff_id;
};
const isDirector = (db, uid) => !!db.users[uid]?.testFunds;
const isManager = (db, uid) => { const u = db.users[uid]; return !!u && (u.canReview || E.canSettle(u) || u.testFunds); };

const pubProfile = (p) => ({ status: p.status, staffId: p.staff_id, requestedName: p.requested_name, claimId: p.claim_id, email: p.email, admin: isAdmin(p) });
const claimable = (id) => STAFF.some((s) => s.id === id && !s.guest && !s.testFunds);

// Roster ids that are spoken for: owned by a character, or (unless ownedOnly) reserved by an approval.
async function claimedIds(ownedOnly = false) {
  const { data, error } = await sb.from("profiles").select("staff_id,claim_id");
  if (error) throw error;
  return new Set(data.flatMap((r) => (ownedOnly ? [r.staff_id] : [r.staff_id, r.claim_id]).filter(Boolean)));
}

async function integrity() {
  const dump = (mod) => Object.keys(mod).sort().map((k) => k + "=" + (typeof mod[k] === "function" ? mod[k].toString() : JSON.stringify(mod[k]))).join("\n");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode([C, E, P].map(dump).join("\n--\n")));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function handle(req, route, url) {
  const m = req.method, seg = route.split("/").filter(Boolean), now = Date.now();
  const body = m === "POST" ? await readBody(req) : {};

  // ---- public: create an account request (pending until the director approves it in-game)
  if (m === "POST" && route === "/signup") {
    const email = clean(body.email, 120).toLowerCase(), name = clean(body.name, 24), password = String(body.password ?? "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Email không hợp lệ");
    if (name.length < 1) throw new HttpError(400, "Cần nhập tên");
    if (password.length < 8 || password.length > 72) throw new HttpError(400, "Mật khẩu từ 8 đến 72 ký tự");
    const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !data?.user) throw new HttpError(400, "Không tạo được tài khoản (email có thể đã đăng ký)");
    const { error: e2 } = await sb.from("profiles").insert({ user_id: data.user.id, email, requested_name: name });
    if (e2) { await sb.auth.admin.deleteUser(data.user.id); throw new HttpError(500, "Không tạo được hồ sơ, thử lại"); }
    return { ok: true };
  }

  // Digest of the rule modules, compared against tools/integrity.mjs to prove the deployed copy matches the repo.
  if (m === "GET" && route === "/_integrity") return { sha256: await integrity() };

  const p = await session(req);

  if (m === "GET" && route === "/me") {
    const user = p.staff_id ? await mutate((db) => db.users[p.staff_id] ?? null) : null;
    return { profile: pubProfile(p), user };
  }

  // ---- character creation (after approval, once)
  if (m === "POST" && route === "/character") {
    if (p.status !== "approved") throw new HttpError(403, "Tài khoản chưa được duyệt");
    if (p.staff_id) throw new HttpError(409, "Bạn đã tạo nhân vật rồi");
    const name = clean(body.name, 24), pick = STARTER_CHARS.find((c) => c.actor === body.actor && c.gender === body.gender);
    if (name.length < 2) throw new HttpError(400, "Tên nhân vật từ 2 ký tự");
    if (!pick) throw new HttpError(400, "Nhân vật khởi đầu không hợp lệ");
    const used = await claimedIds(true);   // staff ids already owned by a character
    let created;
    await mutate((db) => {
      let id = p.claim_id && claimable(p.claim_id) && db.users[p.claim_id] && !used.has(p.claim_id) ? p.claim_id : null;
      if (id) { db.users[id].name = name; created = db.users[id]; }
      else {
        const base = "u_" + (name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, "") || "x");
        id = base; let n = 2; while (db.users[id] || used.has(id)) id = base + n++;
        created = db.users[id] = E.newUser({ id, name, job: "Nhân viên", canReview: false }, {});
      }
      created.actor = pick.actor; created.gender = pick.gender;
    });
    const { error } = await sb.from("profiles").update({ staff_id: created.id }).eq("user_id", p.user_id).is("staff_id", null);
    sessions.clear();
    if (error) throw new HttpError(409, "Không lưu được nhân vật, thử lại");
    return created;
  }

  const uid = player(p);

  // ---- admin: top up RC for any player (checked here on the server, never trusting the client)
  if (m === "POST" && route === "/admin/grant") {
    if (!isAdmin(p)) throw new HttpError(403, "Chỉ tài khoản admin mới cấp RC");
    return mutate((db) => E.adminGrant(db, String(body.targetId ?? ""), body.amount, uid, now));
  }

  // ---- director: approve account requests
  if (route === "/accounts" && m === "GET") {
    await mutate((db) => { if (!isDirector(db, uid)) throw new HttpError(403, "Chỉ Giám đốc duyệt tài khoản"); });
    const { data, error } = await sb.from("profiles").select("user_id,email,requested_name,created_at").eq("status", "pending").order("created_at");
    if (error) throw error;
    const taken = await claimedIds();
    return { pending: data.map((r) => ({ userId: r.user_id, email: r.email, name: r.requested_name, at: r.created_at })),
      free: STAFF.filter((s) => claimable(s.id) && !taken.has(s.id)).map((s) => ({ id: s.id, name: s.name, job: s.job })) };
  }
  if (seg[0] === "accounts" && seg.length === 2 && m === "POST") {
    await mutate((db) => { if (!isDirector(db, uid)) throw new HttpError(403, "Chỉ Giám đốc duyệt tài khoản"); });
    const action = body.action, claim = body.claimId ? String(body.claimId) : null;
    if (!["approve", "reject"].includes(action)) throw new HttpError(400, "Hành động không hợp lệ");
    if (claim) { if (!claimable(claim) || (await claimedIds()).has(claim)) throw new HttpError(409, "Vị trí này không còn trống"); }
    const { data, error } = await sb.from("profiles").update(action === "approve"
      ? { status: "approved", claim_id: claim, approved_by: uid, approved_at: new Date().toISOString() }
      : { status: "rejected", approved_by: uid, approved_at: new Date().toISOString() })
      .eq("user_id", seg[1]).eq("status", "pending").select("user_id");
    if (error) throw error;
    if (!data?.length) throw new HttpError(404, "Không tìm thấy yêu cầu đang chờ");
    return { ok: true };
  }

  // ---- game rules (economy.js)
  const id = (i) => decodeURIComponent(seg[i] ?? "");
  const run = (fn) => mutate((db) => fn(db));
  if (m === "GET") {
    if (route === "/users") return run((db) => { E.sweepShifts(db, now); return Object.values(db.users); });
    if (seg[0] === "users" && seg.length === 2) return run((db) => db.users[id(1)] ?? (() => { throw new HttpError(404, "Không tìm thấy nhân sự"); })());
    if (seg[0] === "users" && seg[2] === "ledger") return run((db) => {
      if (id(1) !== uid && !isManager(db, uid)) throw new HttpError(403, "Không có quyền xem");
      return db.ledger.filter((e) => e.uid === id(1)).reverse();
    });
    if (seg[0] === "users" && seg[2] === "garden") return run((db) => E.gardenOf(db.users[id(1)] ?? (() => { throw new HttpError(404, "Không tìm thấy nhân sự"); })()));
    if (route === "/tasks") return run((db) => db.tasks);
    if (route === "/ledger") return run((db) => { if (!isManager(db, uid)) throw new HttpError(403, "Không có quyền xem"); return [...db.ledger].reverse(); });
    if (route === "/settlements") return run((db) => { if (!isManager(db, uid)) throw new HttpError(403, "Không có quyền xem"); return [...(db.settlements || [])].reverse(); });
    if (route === "/showcase") return run((db) => db.showcase || []);
    if (route === "/news") return run((db) => db.news || []);
    if (seg[0] === "chat" && seg.length === 2) return chatList(id(1), Number(url.searchParams.get("since") || 0));
  }
  if (m === "POST") {
    if (route === "/shifts/check-in") return run((db) => E.checkIn(db, uid, body.mode, now));
    if (route === "/shifts/check-out") return run((db) => E.checkOut(db, uid, now));
    if (route === "/tasks") return run((db) => E.assignTask(db, uid, body, now));
    if (seg[0] === "tasks" && seg.length === 3) {
      const t = id(1);
      if (seg[2] === "extend") return run((db) => E.extendTask(db, uid, t, body.due, now));
      if (seg[2] === "submit") return run((db) => E.submitTask(db, uid, t, body, now));
      if (seg[2] === "review") return run((db) => E.reviewTask(db, uid, t, body, now));
      if (seg[2] === "revoke") return run((db) => E.revokeTask(db, uid, t, body.reason, now));
    }
    if (route === "/shop/buy") return run((db) => E.buy(db, uid, body.itemId, now));
    if (route === "/equip") return run((db) => E.equip(db, uid, body.slot, body.itemId));
    if (route === "/vehicles/upgrade") return run((db) => E.upgradeVehicle(db, uid, body.line, now));
    if (route === "/garden/plant") return run((db) => E.plantSeed(db, uid, body.plot, body.seedId, now));
    if (route === "/garden/water") return run((db) => E.waterPlot(db, uid, body.plot, now));
    if (route === "/garden/harvest") return run((db) => E.harvestPlot(db, uid, body.plot, now));
    if (route === "/garden/fish") return run((db) => E.catchFish(db, uid, now));
    if (seg[0] === "settlements" && seg.length === 2) return run((db) => E.settleRevoke(db, uid, id(1), body.action, body.note, now));
    if (route === "/showcase") return run((db) => E.addShowcase(db, uid, body, now));
    if (seg[0] === "showcase" && seg[1] === "pin") return run((db) => E.pinTask(db, uid, id(2), body, now));
    if (seg[0] === "showcase" && seg[2] === "move") return run((db) => E.moveShowcase(db, uid, id(1), body.dir));
    if (route === "/news") return run((db) => E.postNews(db, uid, body, now));
    if (route === "/news/read") return run((db) => E.markNewsRead(db, uid));
    if (seg[0] === "news" && seg[2] === "pin") return run((db) => E.pinNews(db, uid, id(1), body.pinned));
    if (seg[0] === "news" && seg[2] === "vote") return run((db) => E.votePoll(db, uid, id(1), body.option, now));
    if (seg[0] === "news" && seg[2] === "close") return run((db) => E.closePoll(db, uid, id(1)));
    if (seg[0] === "chat" && seg.length === 2) return chatSend(id(1), uid, body.text, p);
  }
  if (m === "DELETE") {
    if (seg[0] === "showcase" && seg.length === 2) return run((db) => E.removeShowcase(db, uid, id(1)));
    if (seg[0] === "news" && seg.length === 2) return run((db) => E.removeNews(db, uid, id(1)));
  }
  throw new HttpError(404, "Không có chức năng này");
}

async function chatList(room, since) {
  if (!ROOMS.includes(room)) throw new HttpError(400, "Phòng không hợp lệ");
  const { data, error } = await sb.from("chat_messages").select("id,room,staff_id,name,text,created_at").eq("room", room).gt("created_at", new Date(since || 0).toISOString()).order("id", { ascending: false }).limit(50);
  if (error) throw error;
  return data.reverse().map((r) => ({ id: String(r.id), room: r.room, uid: r.staff_id, name: r.name, text: r.text, t: Date.parse(r.created_at) }));
}
async function chatSend(room, uid, text, p) {
  if (!ROOMS.includes(room)) throw new HttpError(400, "Phòng không hợp lệ");
  const t = clean(text, 80);
  if (!t) throw new HttpError(400, "Tin nhắn trống");
  const db = await mutate((d) => d);
  const u = db.users[uid];
  if (!u || E.isGuest(u)) throw new HttpError(403, "Tài khoản Khách không chat tự do");
  const { data: last } = await sb.from("chat_messages").select("created_at").eq("staff_id", uid).order("id", { ascending: false }).limit(1);
  if (last?.[0] && Date.now() - Date.parse(last[0].created_at) < 800) throw new HttpError(429, "Gửi chậm lại một chút");
  const { error } = await sb.from("chat_messages").insert({ room, staff_id: uid, name: clean(u.name, 24), text: t });
  if (error) throw error;
  return { ok: true };
}

async function readBody(req) {
  const txt = await req.text();
  if (txt.length > MAX_BODY) throw new HttpError(413, "Dữ liệu gửi lên quá lớn");
  if (!txt) return {};
  try { const b = JSON.parse(txt); return b && typeof b === "object" && !Array.isArray(b) ? b : {}; } catch { throw new HttpError(400, "JSON không hợp lệ"); }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  try {
    const url = new URL(req.url), route = url.pathname.replace(/^\/(functions\/v1\/)?tred-api/, "") || "/";
    return json(await handle(req, route, url));
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    if (err instanceof E.EconomyError) return json({ error: err.message }, 400);
    console.error(err);
    return json({ error: "Lỗi máy chủ" }, 500);
  }
});
