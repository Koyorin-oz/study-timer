// utils.js — small helper functions used everywhere (dates, formatting, safety)

/** Make a short unique id, e.g. "k3f9x2a1" */
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const pad = (n) => String(n).padStart(2, "0");

/** 1500000 ms -> "25:00"; over an hour -> "1:05:00" */
export function fmtClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** 95 -> "1h 35m", 40 -> "40m", 0 -> "0m" */
export function fmtMinutes(min) {
  const m = Math.round(min || 0);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return `${r}m`;
  return r ? `${h}h ${r}m` : `${h}h`;
}

/* ---------- Dates ----------
   We store days as "YYYY-MM-DD" strings in LOCAL time, so a session at 11pm
   counts for today (toISOString would use UTC and could shift the day). */
export function dateKey(d = new Date()) {
  const x = new Date(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}
export const todayKey = () => dateKey(new Date());

/** "2026-12-12" -> Date at local midnight */
export function parseKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

/** Monday of the week containing `date` */
export function startOfWeek(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = (d.getDay() + 6) % 7; // Monday = 0
  return addDays(d, -day);
}

export function startOfMonth(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

/** Whole days from today to `key` (negative = in the past) */
export function daysUntil(key) {
  const today = parseKey(todayKey());
  return Math.round((parseKey(key) - today) / 86400000);
}

/** "Today", "Tomorrow", "Yesterday", "in 5 days", "3 days ago" */
export function relativeDay(key) {
  const n = daysUntil(key);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

export function fmtDate(key, opts = { day: "numeric", month: "short" }) {
  return parseKey(key).toLocaleDateString(undefined, opts);
}

export function fmtTime(date) {
  return new Date(date).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

/** Stop user text being treated as HTML (prevents broken layouts and XSS). */
export function esc(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

/** Trigger a file download from a string */
export function download(filename, text, type = "text/plain") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Read the form inside a modal into a plain object */
export function formData(form) {
  const out = {};
  new FormData(form).forEach((v, k) => (out[k] = typeof v === "string" ? v.trim() : v));
  form.querySelectorAll('input[type="checkbox"]').forEach((c) => (out[c.name] = c.checked));
  return out;
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Burning the midnight oil";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

/** Chart drawing width: smaller on phones so labels stay readable */
export const chartWidth = (desktop) => (window.innerWidth < 680 ? 420 : desktop);
