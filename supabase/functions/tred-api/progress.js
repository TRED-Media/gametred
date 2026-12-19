// XP / level rules from the official brief (section 5-6). Local prototype only:
// the real source of truth will be the company dashboard backend.
export const CHECKIN_XP = 2;
export const CHECKIN_RC = 0;

export function levelInfo(xp) {
  const minXp = (n) => 25 * n * (n - 1);
  let level = 1;
  while (xp >= minXp(level + 1)) level++;
  const title = level >= 20 ? "Huyền thoại T-RED" : level >= 10 ? "Chuyên gia" : level >= 5 ? "Đồng đội tin cậy" : "Người khởi hành";
  return { level, title, floor: minXp(level), next: minXp(level + 1) };
}

// Day key in Asia/Ho_Chi_Minh (YYYY-MM-DD).
export function vnDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(date);
}
// Hour of day (0-23) in Asia/Ho_Chi_Minh (UTC+7, no DST).
export const vnHour = (ms) => new Date(ms + 7 * 3600e3).getUTCHours();
