// planner.js — study-plan logic (no HTML): availability, free time slots,
// the built-in scheduler, and checking whatever the AI proposes.
//
// Both engines share the same rule: a session may only go in a FREE SLOT
// computed here (inside your availability, not clashing with timed events or
// sessions you already accepted). The AI picks among slots; it can't invent times.

import { getState } from "./storage.js";
import { PRIORITIES } from "./data.js";
import { uid, dateKey, todayKey, addDays, parseKey, daysUntil, pad } from "./utils.js";

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const toMin = (hhmm) => { const [h, m] = String(hhmm).split(":").map(Number); return h * 60 + (m || 0); };
export const toHHMM = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

/** "16:30-19:00, 20:00-21:00" -> [{ start: 990, end: 1140 }, …] (invalid parts are skipped) */
export function parseWindows(text = "") {
  return String(text).split(/[,;]+/).map((part) => {
    const m = part.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*[-–]\s*(\d{1,2})(?::(\d{2}))?$/);
    if (!m) return null;
    const start = Number(m[1]) * 60 + Number(m[2] || 0);
    const end = Number(m[3]) * 60 + Number(m[4] || 0);
    return start < end && end <= 24 * 60 ? { start, end } : null;
  }).filter(Boolean).sort((a, b) => a.start - b.start);
}

export const windowsValid = (text) => !String(text).trim() || parseWindows(text).length === String(text).split(/[,;]+/).filter((p) => p.trim()).length;

export function plannerSettings() {
  const s = getState().settings;
  const p = s.planner;
  return { ...p, sessionMin: Number(p.sessionMin) || Number(s.focus) || 25, breakMin: Math.max(0, Number(p.breakMin) || 0) };
}

const EVENT_LENGTH = { exam: 120, meeting: 60, deadline: 0, revision: 60, other: 60 };

/** Time ranges already taken on a day: timed events + accepted/done plan sessions */
function busyRanges(key, { ignoreId } = {}) {
  const st = getState();
  const out = [];
  for (const e of st.events) {
    if (e.date !== key || !e.time) continue;
    const len = EVENT_LENGTH[e.type] ?? 60;
    if (len) out.push({ start: toMin(e.time), end: toMin(e.time) + len });
  }
  for (const p of st.plan) {
    if (p.date !== key || p.id === ignoreId || p.status === "proposed" || p.status === "skipped") continue;
    out.push({ start: toMin(p.start), end: toMin(p.start) + p.minutes });
  }
  return out;
}

const overlaps = (a, b) => a.start < b.end && b.start < a.end;

/** Free start times on a day, as minutes after midnight */
export function freeSlots(key, settings = plannerSettings()) {
  const windows = parseWindows(settings.availability[parseKey(key).getDay()]);
  const busy = busyRanges(key);
  const len = settings.sessionMin;
  const step = len + settings.breakMin;
  const now = new Date();
  const earliest = key === todayKey() ? now.getHours() * 60 + now.getMinutes() + 5 : 0;
  const slots = [];
  for (const w of windows) {
    for (let t = w.start; t + len <= w.end; t += step) {
      if (t < earliest) continue;
      const r = { start: t, end: t + len };
      // Keep a break's worth of space around anything already booked
      if (busy.some((b) => overlaps({ start: r.start - settings.breakMin, end: r.end + settings.breakMin }, b))) continue;
      slots.push(t);
    }
  }
  return slots;
}

/** Every free slot over the planning horizon: { "2026-12-15": ["17:00", …], … } */
export function slotMap(settings = plannerSettings()) {
  const map = {};
  for (let i = 0; i < settings.horizon; i++) {
    const key = dateKey(addDays(new Date(), i));
    const slots = freeSlots(key, settings);
    if (slots.length) map[key] = slots.map(toHHMM);
  }
  return map;
}

/** What needs study time: open tasks, upcoming exams, deadlines, project deadlines */
export function studyNeeds(settings = plannerSettings()) {
  const st = getState();
  const today = todayKey();
  const lastDay = dateKey(addDays(new Date(), settings.horizon - 1));
  const accepted = st.plan.filter((p) => p.status === "accepted" && p.date >= today);
  const needs = [];

  for (const t of st.tasks) {
    if (t.done) continue;
    const left = Math.max(0, (t.estimate || 1) - (t.pomodoros || 0)) - accepted.filter((p) => p.taskId === t.id).length;
    if (left <= 0) continue;
    if (t.due && t.due < today) {
      needs.push({ kind: "task", taskId: t.id, subjectId: t.subjectId, title: t.title, sessions: left, deadline: today, priority: "high", overdue: true });
    } else {
      needs.push({ kind: "task", taskId: t.id, subjectId: t.subjectId, title: t.title, sessions: left, deadline: t.due && t.due <= lastDay ? t.due : lastDay, priority: t.priority || "none" });
    }
  }

  for (const e of st.events) {
    const d = daysUntil(e.date);
    if (d < 1 || (e.type !== "exam" && e.type !== "deadline")) continue;
    const already = accepted.filter((p) => p.eventId === e.id).length;
    const want = e.type === "exam" ? Math.min(8, Math.max(2, Math.round(d / 2))) : 2;
    const sessions = want - already;
    if (sessions <= 0) continue;
    const deadline = dateKey(addDays(parseKey(e.date), -1));
    needs.push({
      kind: e.type, eventId: e.id, subjectId: e.subjectId, sessions, priority: d <= 7 ? "high" : "medium",
      title: e.type === "exam" ? `Revise for ${e.title}` : `Work on ${e.title}`,
      deadline: deadline <= lastDay ? deadline : lastDay, date: e.date, spread: e.type === "exam",
    });
  }

  for (const p of st.subjects) {
    if (p.type !== "project" || p.archived || !p.deadline || daysUntil(p.deadline) < 1) continue;
    if (needs.some((n) => n.subjectId === p.id)) continue; // its tasks already cover it
    needs.push({ kind: "project", subjectId: p.id, title: `Work on ${p.name}`, sessions: 2, priority: "medium", deadline: p.deadline <= lastDay ? p.deadline : lastDay });
  }
  return needs;
}

/* ---------------- Built-in scheduler (works offline, no API key) ----------------
   Earliest deadline first, at most `maxPerDay` sessions a day, no more than two
   of the same subject a day, never the same subject back-to-back, and exam
   revision is spread out (each revision unit has a "not before" day). */
export function localPlan(settings = plannerSettings()) {
  const needs = studyNeeds(settings);
  const units = [];
  for (const n of needs) {
    const span = Math.max(1, daysUntil(n.deadline) + 1);
    for (let i = 0; i < n.sessions; i++) {
      const notBefore = n.spread ? dateKey(addDays(new Date(), Math.floor((i * span) / n.sessions))) : todayKey();
      units.push({ ...n, notBefore, part: i + 1 });
    }
  }
  const rank = (u) => [u.deadline, PRIORITIES[u.priority]?.rank ?? 3];
  units.sort((a, b) => { const [da, pa] = rank(a), [db, pb] = rank(b); return da === db ? pa - pb : da < db ? -1 : 1; });

  const out = [];
  const skipped = [];
  for (let i = 0; i < settings.horizon && units.length; i++) {
    const key = dateKey(addDays(new Date(), i));
    const slots = freeSlots(key, settings);
    const existing = getState().plan.filter((p) => p.date === key && p.status === "accepted").length;
    const room = Math.max(0, settings.maxPerDay - existing);
    const perSubject = {};
    let last = null;
    for (const start of slots.slice(0, room)) {
      const idx = units.findIndex((u) => u.notBefore <= key && u.deadline >= key && (perSubject[u.subjectId] || 0) < 2 && (u.subjectId !== last || !u.subjectId));
      const pick = idx >= 0 ? idx : units.findIndex((u) => u.notBefore <= key && u.deadline >= key);
      if (pick < 0) break;
      const [u] = units.splice(pick, 1);
      perSubject[u.subjectId] = (perSubject[u.subjectId] || 0) + 1;
      last = u.subjectId;
      out.push(proposal({ date: key, start: toHHMM(start), minutes: settings.sessionMin, subjectId: u.subjectId, taskId: u.taskId, eventId: u.eventId,
        title: u.title, reason: reasonFor(u) }, "local"));
    }
    // Units whose deadline has passed without a slot can't be placed any more
    for (let j = units.length - 1; j >= 0; j--) if (units[j].deadline <= key) skipped.push(...units.splice(j, 1));
  }
  skipped.push(...units);
  return { sessions: out, unplaced: summarizeUnplaced(skipped), summary: localSummary(out, needs) };
}

function reasonFor(u) {
  if (u.overdue) return "Overdue — catching up first.";
  if (u.kind === "exam") return `Revision ${u.part} before the exam on ${parseKey(u.date).toLocaleDateString(undefined, { day: "numeric", month: "short" })}.`;
  if (u.kind === "deadline") return "Ahead of the deadline.";
  if (u.kind === "project") return "Keeps the project moving before its deadline.";
  return u.deadline && u.deadline !== todayKey() ? `Due ${parseKey(u.deadline).toLocaleDateString(undefined, { day: "numeric", month: "short" })}.` : "Open task.";
}

function summarizeUnplaced(units) {
  const map = {};
  for (const u of units) map[u.title] = (map[u.title] || 0) + 1;
  return Object.entries(map).map(([title, count]) => ({ title, count }));
}

function localSummary(sessions, needs) {
  if (!needs.length) return "Nothing to plan yet — add tasks, exams or deadlines first.";
  const days = new Set(sessions.map((s) => s.date)).size;
  return `${sessions.length} session${sessions.length === 1 ? "" : "s"} over ${days} day${days === 1 ? "" : "s"}, earliest deadlines first, exam revision spread out.`;
}

export function proposal(fields, source) {
  return { id: uid(), status: "proposed", source, minutes: plannerSettings().sessionMin, subjectId: "", taskId: "", eventId: "", reason: "", ...fields };
}

/* ---------------- AI support ---------------- */

/** Everything the AI needs, as compact JSON-able data (ids so we can map back) */
export function aiContext(settings = plannerSettings()) {
  const st = getState();
  const subjects = st.subjects.filter((s) => !s.archived).map((s) => ({ id: s.id, name: s.name, type: s.type, ...(s.deadline ? { deadline: s.deadline } : {}) }));
  const tasks = st.tasks.filter((t) => !t.done).map((t) => ({
    id: t.id, title: t.title, subjectId: t.subjectId, type: t.type, priority: t.priority, due: t.due || null,
    sessionsLeft: Math.max(0, (t.estimate || 1) - (t.pomodoros || 0)),
  }));
  const events = st.events.filter((e) => daysUntil(e.date) >= 0 && daysUntil(e.date) <= settings.horizon + 30)
    .map((e) => ({ id: e.id, title: e.title, type: e.type, date: e.date, time: e.time || null, subjectId: e.subjectId }));
  const recent = {};
  for (const s of st.sessions) if (daysUntil(s.date) >= -14) recent[s.subjectId || ""] = (recent[s.subjectId || ""] || 0) + s.minutes;
  return {
    today: todayKey(),
    weekday: DAY_NAMES[new Date().getDay()],
    sessionMinutes: settings.sessionMin,
    maxSessionsPerDay: settings.maxPerDay,
    alreadyPlanned: st.plan.filter((p) => p.status === "accepted" && p.date >= todayKey()).map((p) => ({ date: p.date, start: p.start, subjectId: p.subjectId, taskId: p.taskId })),
    subjects, tasks, events,
    minutesStudiedLast14DaysBySubject: recent,
    freeSlots: slotMap(settings),
    studentNotes: settings.notes || "",
  };
}

/** Keep only AI sessions that use a real free slot and real ids. Returns { sessions, dropped } */
export function validateAiPlan(raw, settings = plannerSettings()) {
  const st = getState();
  const slots = slotMap(settings);
  const used = new Set();
  const perDay = {};
  for (const p of st.plan) if (p.status === "accepted") perDay[p.date] = (perDay[p.date] || 0) + 1;
  const subjectIds = new Set(st.subjects.map((s) => s.id));
  const tasks = new Map(st.tasks.map((t) => [t.id, t]));
  const eventIds = new Set(st.events.map((e) => e.id));
  const out = [];
  let dropped = 0;
  for (const s of Array.isArray(raw?.sessions) ? raw.sessions : []) {
    const date = String(s.date || "");
    const start = String(s.start || "").padStart(5, "0");
    const slotKey = `${date} ${start}`;
    if (!slots[date]?.includes(start) || used.has(slotKey) || (perDay[date] || 0) >= settings.maxPerDay) { dropped++; continue; }
    const task = tasks.get(s.taskId);
    const subjectId = subjectIds.has(s.subjectId) ? s.subjectId : task?.subjectId || "";
    used.add(slotKey);
    perDay[date] = (perDay[date] || 0) + 1;
    out.push(proposal({
      date, start, minutes: settings.sessionMin, subjectId, taskId: task ? task.id : "", eventId: eventIds.has(s.eventId) ? s.eventId : "",
      title: String(s.title || task?.title || "Study session").slice(0, 120), reason: String(s.reason || "").slice(0, 200),
    }, "ai"));
  }
  out.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  return { sessions: out, dropped };
}

/** Would this session clash with something? Used when editing by hand. */
export function clashFor(item) {
  const r = { start: toMin(item.start), end: toMin(item.start) + Number(item.minutes) };
  return busyRanges(item.date, { ignoreId: item.id }).some((b) => overlaps(r, b));
}
