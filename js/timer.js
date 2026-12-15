// timer.js — the Pomodoro + stopwatch "engine". No HTML here, just logic.
//
// KEY IDEA (why the timer stays accurate):
// We never count down by subtracting 1 every second — browsers slow down
// timers in background tabs, so that drifts. Instead we store the exact
// moment the phase ENDS (endsAt) and work out  remaining = endsAt - now.
// However late a tick arrives, the number shown is always correct.

import { getState, update } from "./storage.js";
import { playAlarm } from "./sound.js";
import { notify, toast } from "./ui.js";
import { uid, dateKey, fmtMinutes } from "./utils.js";

export const PHASE_LABEL = { focus: "Focus", short: "Short break", long: "Long break" };

/* ---- Tiny event system so screens can react: on("tick", fn) ---- */
const bus = new EventTarget();
export const on = (type, fn) => bus.addEventListener(type, (e) => fn(e.detail));
const emit = (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail }));

function durationMs(phase) {
  const s = getState().settings;
  const min = phase === "focus" ? s.focus : phase === "short" ? s.short : s.long;
  return Math.max(1, Number(min) || 1) * 60000;
}

function freshTimer() {
  return {
    mode: "pomodoro", // or "stopwatch"
    phase: "focus",
    status: "idle", // "idle" | "running" | "paused"
    endsAt: null, // timestamp (ms) when the running phase finishes
    remaining: durationMs("focus"), // ms left, used while paused/idle
    duration: durationMs("focus"),
    cycle: 0, // focus sessions finished since the last long break
    sessionStart: null,
    subjectId: "",
    taskId: "",
    distractions: 0,
    note: "",
    planId: "", // planner session this focus block belongs to
    lock: freshLock(),
    sw: { status: "idle", startedAt: null, elapsed: 0, lastReminder: 0 },
  };
}

/* Focus-lock bookkeeping for the current session (see focuslock.js) */
const freshLock = () => ({ on: false, violations: 0, awayMs: 0, awaySince: null, pausedAt: null, reason: "" });

/** The live timer object (created on first use, repaired if an old save is missing fields) */
export function T() {
  const s = getState();
  if (!s.timer) s.timer = freshTimer();
  if (!s.timer.sw) s.timer.sw = freshTimer().sw;
  if (!s.timer.lock) s.timer.lock = freshLock();
  return s.timer;
}

const save = () => update(() => {}, { silent: true });
const changed = () => { save(); emit("change", snapshot()); };
export const notifyChange = changed;

/** Is a focus block in progress (running or paused)? Breaks don't count. */
export function inFocusSession() {
  const t = T();
  return t.mode === "stopwatch" ? t.sw.status !== "idle" : t.phase === "focus" && t.status !== "idle";
}
export function isFocusRunning() {
  const t = T();
  return t.mode === "stopwatch" ? t.sw.status === "running" : t.phase === "focus" && t.status === "running";
}

export function remainingMs() {
  const t = T();
  return t.status === "running" ? Math.max(0, t.endsAt - Date.now()) : t.remaining;
}

export function stopwatchMs() {
  const sw = T().sw;
  return sw.status === "running" ? Date.now() - sw.startedAt : sw.elapsed;
}

/** Everything a screen needs to draw the timer */
export function snapshot() {
  const t = T();
  const rem = remainingMs();
  return {
    mode: t.mode,
    phase: t.phase,
    status: t.status,
    remaining: rem,
    duration: t.duration,
    progress: t.duration ? 1 - rem / t.duration : 0,
    cycle: t.cycle,
    longEvery: getState().settings.longEvery,
    distractions: t.distractions,
    swStatus: t.sw.status,
    swElapsed: stopwatchMs(),
    planId: t.planId,
    lock: { ...t.lock, awayMs: lockAwayMs() },
  };
}

/* ================= Pomodoro controls ================= */

export function start() {
  const t = T();
  if (t.status === "running") return;
  if (t.sw.status === "running") swPause(); // only one clock at a time
  t.endsAt = Date.now() + t.remaining;
  if (t.phase === "focus" && !t.sessionStart) t.sessionStart = new Date().toISOString();
  t.status = "running";
  changed();
}

export function pause() {
  const t = T();
  if (t.status !== "running") return;
  t.remaining = Math.max(0, t.endsAt - Date.now());
  t.endsAt = null;
  t.status = "paused";
  changed();
}

export const toggle = () => (T().status === "running" ? pause() : start());

/** Restart the current phase from full time (unsaved focus time is discarded) */
export function reset() {
  setPhase(T().phase);
}

/** Jump to the next phase. Focus time already done (1 min+) is still saved. */
export function skip() {
  const t = T();
  if (t.phase === "focus") {
    const done = t.duration - remainingMs();
    if (done >= 60000) recordFocus(done, Date.now(), false);
    setPhase("short");
  } else {
    setPhase("focus");
  }
}

export function setPhase(phase) {
  const t = T();
  t.phase = phase;
  t.status = "idle";
  t.endsAt = null;
  t.duration = durationMs(phase);
  t.remaining = t.duration;
  t.sessionStart = null;
  changed();
}

/** Called when settings change: idle timers pick up the new length straight away */
export function syncDurations() {
  const t = T();
  if (t.status === "idle") {
    t.duration = durationMs(t.phase);
    t.remaining = t.duration;
    changed();
  }
}

export function setMode(mode) {
  T().mode = mode;
  changed();
}

export function linkTo({ subjectId, taskId, planId = "" }) {
  const t = T();
  if (subjectId !== undefined) t.subjectId = subjectId;
  if (taskId !== undefined) t.taskId = taskId;
  t.planId = planId;
  save();
}

/** Time spent away from a locked session (doesn't count when penalty = "flag") */
function lockAwayMs() {
  const l = T().lock;
  return l.awayMs + (l.awaySince ? Date.now() - l.awaySince : 0);
}

/** Extra session fields when focus lock was on, and reset its counters */
function takeLockStats() {
  const l = T().lock;
  if (!l.on && !l.violations) return {};
  const stats = { locked: true, lockBreaks: l.violations, awayMinutes: Math.round(lockAwayMs() / 6000) / 10 };
  l.violations = 0; l.awayMs = 0; l.awaySince = l.awaySince ? Date.now() : null;
  return stats;
}

/** Mark the linked planner session as done */
function finishPlan(s, sessionId) {
  const t = T();
  const p = t.planId && s.plan.find((x) => x.id === t.planId);
  if (p) { p.status = "done"; p.sessionId = sessionId; }
  t.planId = "";
}

export function setNote(text) {
  T().note = text;
  save();
}

export function addDistraction() {
  const t = T();
  t.distractions += 1;
  changed();
}

/** Save a finished (or partly finished) focus session */
function recordFocus(ms, endedAt, completed) {
  const t = T();
  const lock = takeLockStats();
  const counted = Math.max(0, ms - (lock.awayMinutes || 0) * 60000);
  const minutes = Math.round((counted / 60000) * 10) / 10;
  const session = {
    id: uid(),
    kind: "focus",
    start: t.sessionStart || new Date(endedAt - ms).toISOString(),
    end: new Date(endedAt).toISOString(),
    date: dateKey(new Date(endedAt)),
    minutes,
    completed,
    subjectId: t.subjectId || "",
    taskId: t.taskId || "",
    distractions: t.distractions,
    note: t.note.trim(),
    ...lock,
  };
  update((s) => {
    s.sessions.push(session);
    finishPlan(s, session.id);
    const task = s.tasks.find((x) => x.id === session.taskId);
    if (task) {
      task.focusMinutes = (task.focusMinutes || 0) + minutes;
      if (completed) task.pomodoros = (task.pomodoros || 0) + 1;
    }
  });
  t.distractions = 0;
  t.note = "";
  t.sessionStart = null;
}

/** A phase reached zero */
function complete(endedAt) {
  const t = T();
  const s = getState().settings;
  const finished = t.phase;
  let next;

  if (finished === "focus") {
    recordFocus(t.duration, endedAt, true);
    t.cycle += 1;
    next = t.cycle % s.longEvery === 0 ? "long" : "short";
  } else {
    next = "focus";
  }

  t.phase = next;
  t.duration = durationMs(next);
  t.remaining = t.duration;
  t.status = "idle";
  t.endsAt = null;

  // Auto-start only if the app was open when it finished (not hours later)
  const auto = next === "focus" ? s.autoStartFocus : s.autoStartBreaks;
  if (auto && Date.now() - endedAt < 60000) {
    t.endsAt = endedAt + t.duration;
    t.status = "running";
    if (next === "focus") t.sessionStart = new Date(endedAt).toISOString();
  }

  playAlarm(s.sound, s.volume);
  const title = finished === "focus" ? "Focus session complete" : "Break's over";
  const body = finished === "focus"
    ? `Nice work. Time for a ${next === "long" ? "long" : "short"} break.`
    : "Ready for the next focus session?";
  notify(title, body);
  toast(`${title} — ${body}`, { type: "success" });
  changed();
  emit("complete", { finished, next });
}

/* ================= Stopwatch ================= */

export function swStart() {
  const t = T();
  if (t.status === "running") pause();
  if (t.sw.status === "running") return;
  t.sw.startedAt = Date.now() - t.sw.elapsed;
  if (!t.sessionStart) t.sessionStart = new Date().toISOString();
  t.sw.status = "running";
  changed();
}

export function swPause() {
  const sw = T().sw;
  if (sw.status !== "running") return;
  sw.elapsed = Date.now() - sw.startedAt;
  sw.status = "paused";
  changed();
}

/** Stop and save the stopwatch session (if it was at least a minute) */
export function swStop() {
  const t = T();
  const lock = takeLockStats();
  const ms = Math.max(0, stopwatchMs() - (lock.awayMinutes || 0) * 60000);
  if (ms >= 60000) {
    const minutes = Math.round((ms / 60000) * 10) / 10;
    update((s) => {
      const id = uid();
      finishPlan(s, id);
      s.sessions.push({
        id, kind: "stopwatch",
        start: t.sessionStart || new Date(Date.now() - ms).toISOString(),
        end: new Date().toISOString(), date: todayKeyFrom(Date.now()),
        minutes, completed: true,
        subjectId: t.subjectId || "", taskId: t.taskId || "",
        distractions: t.distractions, note: t.note.trim(), ...lock,
      });
      const task = s.tasks.find((x) => x.id === t.taskId);
      if (task) task.focusMinutes = (task.focusMinutes || 0) + minutes;
    });
    toast(`Saved ${fmtMinutes(minutes)} of focus.`, { type: "success" });
  } else if (ms > 0) {
    toast("Sessions under 1 minute aren't saved.");
  }
  t.sw = { status: "idle", startedAt: null, elapsed: 0, lastReminder: 0 };
  t.distractions = 0;
  t.note = "";
  t.sessionStart = null;
  changed();
}

const todayKeyFrom = (ms) => dateKey(new Date(ms));

/* ================= The ticker =================
   A Web Worker keeps ticking reliably even when the tab is in the background
   (normal setInterval can be slowed to once a minute there). */
function tick() {
  const t = T();
  if (t.status === "running" && Date.now() >= t.endsAt) complete(t.endsAt);

  const sw = t.sw;
  const every = getState().settings.breakReminder;
  if (sw.status === "running" && every > 0) {
    const el = stopwatchMs();
    if (el - sw.lastReminder >= every * 60000) {
      sw.lastReminder = el;
      playAlarm("soft", getState().settings.volume);
      notify("Time for a break", `You've been focusing for ${fmtMinutes(el / 60000)}.`);
      toast("You've been going a while — take a short break.", { type: "info" });
      save();
    }
  }
  emit("tick", snapshot());
}

export function startTicker() {
  try {
    const src = "let id;onmessage=()=>{clearInterval(id);id=setInterval(()=>postMessage(0),250)}";
    const worker = new Worker(URL.createObjectURL(new Blob([src], { type: "text/javascript" })));
    worker.onmessage = tick;
    worker.postMessage("start");
  } catch {
    setInterval(tick, 250); // fallback
  }
  document.addEventListener("visibilitychange", tick);
  tick();
}
