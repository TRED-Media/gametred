// Email + password session against Supabase Auth (GoTrue REST, no SDK). Tokens live in localStorage; the access token is
// refreshed shortly before it expires. Account creation goes through the API (/signup) so it stays "pending" until approved.
import { SUPABASE_URL, SUPABASE_KEY, API_BASE } from "./config.js";

const KEY = "tred-world-session";
export class AuthError extends Error {}

const read = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.access_token && s.refresh_token ? s : null; } catch { return null; } };
const write = (s) => { try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch { /* storage unavailable */ } };
const keep = (d) => { const s = { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: Date.now() + (d.expires_in || 3600) * 1000 }; write(s); return s; };

async function post(url, body, headers = {}) {
  let res;
  try { res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, ...headers }, body: JSON.stringify(body) }); }
  catch { throw new AuthError("Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại."); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new AuthError(data.error || data.msg || data.error_description || `Lỗi ${res.status}`);
  return data;
}

export const hasSession = () => !!read();
export async function signIn(email, password) {
  try { keep(await post(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, { email: String(email).trim().toLowerCase(), password })); }
  catch (e) { throw new AuthError(/invalid/i.test(e.message) ? "Sai email hoặc mật khẩu" : e.message); }
}
export const signUp = (email, password, name) => post(`${API_BASE}/signup`, { email, password, name });
export const signOut = () => write(null);

// Valid access token, refreshing it when it expires within a minute. Null when signed out.
export async function getToken() {
  let s = read();
  if (!s) return null;
  if (s.expires_at - Date.now() < 60e3) {
    try { s = keep(await post(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, { refresh_token: s.refresh_token })); }
    catch (e) { if (!/kết nối/.test(e.message)) write(null); throw new AuthError("Phiên đăng nhập hết hạn, hãy đăng nhập lại"); }
  }
  return s.access_token;
}
