// storage.js — the app's single source of truth.
// Every other file reads data with getState() and changes it with update().
// update() saves to localStorage and tells the open screen to redraw.

const KEY = "focus-studio:data";
const SOUND_KEY = "focus-studio:custom-sound";
const VERSION = 1;

export const defaultSettings = () => ({
  theme: "system", // "system" | "light" | "dark"
  accent: "violet",
  preset: "classic",
  focus: 25,
  short: 5,
  long: 15,
  longEvery: 4,
  autoStartBreaks: false,
  autoStartFocus: false,
  sound: "bell",
  volume: 0.6,
  notifications: false,
  tabAwayDistraction: true,
  breakReminder: 50, // stopwatch: remind to take a break after N minutes
  dailyGoal: 120, // minutes
  weeklyGoal: 600,
  mode: "student", // "student" | "professional" | "both"
  qualification: "IGCSE",
  spotify: "",
  ambient: { rain: 0, fire: 0, cafe: 0, white: 0, nature: 0 },
  dashboard: {
    coach: true, goal: true, streak: true, quote: true, today: true,
    exams: true, deadlines: true, week: true, subjects: true,
  },
  onboarded: false,
});

const blank = () => ({
  version: VERSION,
  settings: defaultSettings(),
  subjects: [], // also holds projects (type: "project")
  tasks: [],
  events: [], // calendar: exams, meetings, deadlines, revision
  sessions: [], // finished focus / stopwatch sessions
  timer: null, // live timer state, so a refresh doesn't lose it
  notified: [], // reminder ids already shown
});

let state = blank();
const listeners = new Set();
let onError = () => {};

export const getState = () => state;
export const setErrorHandler = (fn) => (onError = fn);

/** Load saved data. Returns { error } if something went wrong. */
export function load() {
  let raw;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return { error: "unavailable" }; // e.g. private mode with storage blocked
  }
  if (!raw) return {};
  try {
    state = migrate(JSON.parse(raw));
    return {};
  } catch {
    // Keep a copy of the broken data instead of silently throwing it away
    try { localStorage.setItem(KEY + ":backup-" + Date.now(), raw); } catch { /* ignore */ }
    state = blank();
    return { error: "corrupt" };
  }
}

/** Fill in anything missing, so older saves keep working after updates. */
function migrate(data) {
  if (!data || typeof data !== "object") throw new Error("bad data");
  const base = blank();
  const out = { ...base, ...data };
  out.settings = { ...base.settings, ...(data.settings || {}) };
  out.settings.dashboard = { ...base.settings.dashboard, ...(data.settings?.dashboard || {}) };
  out.settings.ambient = { ...base.settings.ambient, ...(data.settings?.ambient || {}) };
  for (const k of ["subjects", "tasks", "events", "sessions", "notified"]) {
    if (!Array.isArray(out[k])) out[k] = [];
  }
  out.version = VERSION;
  return out;
}

let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 120);
}

export function flush() {
  clearTimeout(saveTimer);
  try {
    if (state.notified.length > 300) state.notified = state.notified.slice(-150);
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (err) {
    onError(err.name === "QuotaExceededError" ? "Storage is full — export your data and remove old sessions." : "Couldn't save. Your browser may be blocking storage.");
  }
}

/**
 * Change data safely:  update(s => { s.tasks.push(task) })
 * silent: true saves without redrawing (used while typing, so inputs keep focus).
 */
export function update(fn, { silent = false } = {}) {
  fn(state);
  scheduleSave();
  if (!silent) listeners.forEach((l) => l(state));
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/* ---------- Export / import ---------- */
export const exportJSON = () => JSON.stringify(state, null, 2);

export function importJSON(text) {
  const data = JSON.parse(text); // throws on invalid JSON
  if (!data || !Array.isArray(data.tasks) || !Array.isArray(data.sessions)) {
    throw new Error("This file doesn't look like a Focus Studio backup.");
  }
  state = migrate(data);
  flush();
  listeners.forEach((l) => l(state));
}

export function resetAll() {
  state = blank();
  try { localStorage.removeItem(SOUND_KEY); } catch { /* ignore */ }
  flush();
  listeners.forEach((l) => l(state));
}

/** Replace everything (used for sample data) */
export function replaceState(next) {
  state = migrate(next);
  flush();
  listeners.forEach((l) => l(state));
}

/* Custom alarm sound is stored separately because it can be large */
export function getCustomSound() {
  try { return localStorage.getItem(SOUND_KEY); } catch { return null; }
}
export function setCustomSound(dataUrl) {
  try {
    if (dataUrl) localStorage.setItem(SOUND_KEY, dataUrl);
    else localStorage.removeItem(SOUND_KEY);
    return true;
  } catch {
    return false;
  }
}
