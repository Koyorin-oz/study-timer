// storage.js — the app's single source of truth.
// Every other file reads data with getState() and changes it with update().
// update() saves to localStorage and tells the open screen to redraw.

const KEY = "focus-studio:data";
const SOUND_KEY = "focus-studio:custom-sound";
const AI_KEY = "focus-studio:ai-key";
const VERSION = 3;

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
  focusLock: true, // turns on by itself when a focus session starts: fullscreen + leave detection
  lockPenalty: "pause", // "pause" | "flag" (keep running, time away isn't counted)
  planner: {
    horizon: 14, // days ahead to plan
    maxPerDay: 4,
    sessionMin: 0, // 0 = use the focus length
    breakMin: 10,
    engine: "ai", // "ai" (built-in AI relay or own key) | "local" (offline heuristic)
    notes: "",
    // Keyed by Date#getDay() (0 = Sunday). Comma-separated "HH:MM-HH:MM" windows.
    availability: { 0: "14:00-17:00", 1: "17:00-20:00", 2: "17:00-20:00", 3: "17:00-20:00", 4: "17:00-20:00", 5: "16:00-18:00", 6: "10:00-12:30, 14:00-17:00" },
  },
  ai: { provider: "builtin", model: "", baseUrl: "", remember: true }, // "builtin" = shared relay, no key
  onboarded: false,
});

const blank = () => ({
  version: VERSION,
  settings: defaultSettings(),
  subjects: [], // also holds projects (type: "project")
  tasks: [],
  events: [], // calendar: exams, meetings, deadlines, revision
  sessions: [], // finished focus / stopwatch sessions
  plan: [], // planned study sessions (planner page): proposed / accepted / done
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
  out.settings.planner = { ...base.settings.planner, ...(data.settings?.planner || {}) };
  out.settings.planner.availability = { ...base.settings.planner.availability, ...(data.settings?.planner?.availability || {}) };
  out.settings.ai = { ...base.settings.ai, ...(data.settings?.ai || {}) };
  for (const k of ["subjects", "tasks", "events", "sessions", "plan", "notified"]) {
    if (!Array.isArray(out[k])) out[k] = [];
  }
  // v1 had no built-in AI: anyone without their own key gets it switched on.
  if ((data.version || 1) < 2 && !getAiKey() && out.settings.ai.provider !== "custom") {
    out.settings.ai.provider = "builtin";
    out.settings.planner.engine = "ai";
  }
  // v3 made focus lock the default for every focus session.
  if ((data.version || 1) < 3) out.settings.focusLock = true;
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
  setAiKey("", false);
  flush();
  listeners.forEach((l) => l(state));
}

/** Replace everything (used for sample data) */
export function replaceState(next) {
  state = migrate(next);
  flush();
  listeners.forEach((l) => l(state));
}

/* The AI API key lives outside the main data blob so it never ends up in
   JSON backups. "remember" keeps it in localStorage; otherwise it only lasts
   for this tab (sessionStorage). */
export function getAiKey() {
  try { return sessionStorage.getItem(AI_KEY) || localStorage.getItem(AI_KEY) || ""; } catch { return ""; }
}
export function setAiKey(key, remember) {
  try {
    localStorage.removeItem(AI_KEY);
    sessionStorage.removeItem(AI_KEY);
    if (key) (remember ? localStorage : sessionStorage).setItem(AI_KEY, key);
  } catch { /* storage blocked */ }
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
