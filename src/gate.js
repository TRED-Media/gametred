// Pre-game screens for the online build: sign in / sign up, "waiting for approval", and character creation.
// Resolves with { backend, uid } once the account is approved and has a character. All text goes through textContent (h()).
import { h } from "./ui.js";
import { RemoteBackend } from "./backend.js";
import { STARTER_CHARS } from "./catalog.js";
import { API_BASE } from "./config.js";
import { getToken, hasSession, signIn, signUp, signOut, AuthError } from "./auth.js";

const POLL_MS = 10_000;

export async function runGate(root, { preview, defaultLook = {} }) {
  const backend = new RemoteBackend({ baseUrl: API_BASE, getToken: async () => { const t = await getToken(); if (!t) throw new AuthError("Chưa đăng nhập"); return t; } });
  const show = (...kids) => { root.textContent = ""; root.append(h("div", { class: "card-lg gate-card" }, h("img", { class: "gate-logo", src: "assets/v2/ui/logo.png", alt: "" }), h("h3", {}, "T-RED World"), ...kids)); root.hidden = false; };
  const msg = (el, text, ok = false) => { el.textContent = text; el.className = ok ? "gate-msg ok" : "gate-msg err"; };

  const loginScreen = (note) => new Promise((resolve) => {
    let mode = "in";
    const email = h("input", { type: "email", placeholder: "Email", autocomplete: "email", maxlength: "120" });
    const name = h("input", { type: "text", placeholder: "Tên của bạn (tối đa 24 ký tự)", autocomplete: "name", maxlength: "24" });
    const pass = h("input", { type: "password", placeholder: "Mật khẩu (từ 8 ký tự)", autocomplete: "current-password", maxlength: "72" });
    const out = h("p", { class: "gate-msg" }), go = h("button", { type: "submit", class: "primary" });
    const tabIn = h("button", { type: "button", class: "on" }, "Đăng nhập"), tabUp = h("button", { type: "button" }, "Đăng ký");
    const setMode = (m) => {
      mode = m; tabIn.classList.toggle("on", m === "in"); tabUp.classList.toggle("on", m === "up");
      name.hidden = m === "in"; go.textContent = m === "in" ? "Đăng nhập" : "Gửi yêu cầu đăng ký";
      pass.autocomplete = m === "in" ? "current-password" : "new-password"; msg(out, "");
    };
    tabIn.addEventListener("click", () => setMode("in")); tabUp.addEventListener("click", () => setMode("up"));
    const form = h("form", { class: "gate-form", novalidate: "" }, h("div", { class: "tabs" }, tabIn, tabUp), email, name, pass, go, out);
    form.addEventListener("submit", async (e) => {
      e.preventDefault(); go.disabled = true; msg(out, mode === "in" ? "Đang đăng nhập…" : "Đang gửi…", true);
      try {
        if (mode === "up") { await signUp(email.value, pass.value, name.value); }
        await signIn(email.value, pass.value);
        resolve();
      } catch (err) { msg(out, err.message); go.disabled = false; }
    });
    show(h("p", { class: "muted" }, "Đăng nhập bằng tài khoản của bạn. Tài khoản mới cần Giám đốc duyệt trước khi vào game."), form,
      note ? h("p", { class: "gate-msg err" }, note) : null);
    setMode("in"); email.focus();
  });

  const infoScreen = (title, text, { retry = "Kiểm tra lại", poll = false } = {}) => new Promise((resolve) => {
    let timer = null; const done = (v) => { clearInterval(timer); resolve(v); };
    show(h("h4", {}, title), h("p", {}, text), h("div", { class: "row center wrap" },
      retry ? h("button", { class: "primary", onclick: () => done("retry") }, retry) : null,
      h("button", { class: "ghost", onclick: () => { signOut(); done("out"); } }, "Đăng xuất")));
    if (poll) timer = setInterval(() => done("retry"), POLL_MS);
  });

  const characterScreen = (me) => new Promise((resolve) => {
    let gender = "m", actor = null;
    const name = h("input", { type: "text", placeholder: "Tên nhân vật (2-24 ký tự)", maxlength: "24", value: me.profile.requestedName || "" });
    const grid = h("div", { class: "gate-grid" }), out = h("p", { class: "gate-msg" }), go = h("button", { type: "button", class: "primary" }, "Vào game");
    const tabM = h("button", { type: "button" }, "Nam"), tabF = h("button", { type: "button" }, "Nữ");
    const draw = () => {
      tabM.classList.toggle("on", gender === "m"); tabF.classList.toggle("on", gender === "f"); grid.textContent = "";
      const list = STARTER_CHARS.filter((c) => c.gender === gender); if (!list.some((c) => c.actor === actor)) actor = list[0].actor;
      for (const c of list) {
        const cv = h("canvas", { width: 96, height: 112 }); preview(cv, defaultLook, c.actor);
        grid.append(h("button", { type: "button", class: "pick" + (c.actor === actor ? " on" : ""), onclick: () => { actor = c.actor; draw(); } }, cv, h("span", {}, c.label)));
      }
    };
    tabM.addEventListener("click", () => { gender = "m"; draw(); }); tabF.addEventListener("click", () => { gender = "f"; draw(); });
    go.addEventListener("click", async () => {
      go.disabled = true; msg(out, "Đang tạo nhân vật…", true);
      try { await backend.createCharacter({ name: name.value, gender, actor }); resolve(); }
      catch (err) { msg(out, err.message); go.disabled = false; }
    });
    show(h("h4", {}, "Tạo nhân vật"), h("p", { class: "muted" }, "Chọn kiểu nhân vật khởi đầu và đặt tên riêng. Sau này đổi trang phục ở Tủ đồ."),
      h("div", { class: "tabs" }, tabM, tabF), grid, h("label", { class: "gate-name" }, "Tên nhân vật", name), go, out,
      h("button", { type: "button", class: "ghost", onclick: () => { signOut(); resolve(); } }, "Đăng xuất"));
    draw();
  });

  let note = "";
  for (;;) {
    if (!hasSession()) { await loginScreen(note); note = ""; }
    let me;
    try { me = await backend.me(); }
    catch (err) {
      if (/đăng nhập|hồ sơ/i.test(err.message)) { signOut(); note = err.message; continue; }
      if (await infoScreen("Không vào được game", err.message, { retry: "Thử lại" }) === "out") note = "";
      continue;
    }
    const { status, staffId } = me.profile;
    if (status === "pending") await infoScreen("Đang chờ duyệt", `Yêu cầu của ${me.profile.requestedName} đã gửi. Giám đốc sẽ duyệt trong game, trang này tự kiểm tra lại mỗi 10 giây.`, { poll: true });
    else if (status === "rejected") await infoScreen("Yêu cầu bị từ chối", "Giám đốc đã từ chối tài khoản này. Liên hệ Giám đốc nếu cần.", { retry: null });
    else if (!staffId) await characterScreen(me);
    else { root.hidden = true; return { backend, uid: staffId }; }
  }
}
