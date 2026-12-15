// app.js — starts the app: loads data, draws the navigation, switches pages,
// handles clicks for every screen, keyboard shortcuts, reminders and music.

import { load, getState, update, subscribe, setErrorHandler, flush } from "./storage.js";
import { icon } from "./icons.js";
import { ACCENTS } from "./data.js";
import { toast, notify } from "./ui.js";
import * as timer from "./timer.js";
import * as A from "./actions.js";
import * as lock from "./focuslock.js";
import { trackView } from "./visits.js";
import { fmtClock, esc, todayKey } from "./utils.js";

import dashboard from "./views/dashboard.js";
import timerView, { toggleZen } from "./views/timer.js";
import tasks from "./views/tasks.js";
import subjects from "./views/subjects.js";
import calendar from "./views/calendar.js";
import stats from "./views/stats.js";
import settings from "./views/settings.js";
import planner from "./views/planner.js";

const VIEWS = { dashboard, timer: timerView, tasks, subjects, calendar, planner, stats, settings };
const NAV = [
  ["dashboard", "Dashboard", "home"],
  ["timer", "Timer", "timer"],
  ["tasks", "Tasks", "tasks"],
  ["subjects", "Subjects", "book"],
  ["calendar", "Calendar", "calendar"],
  ["planner", "Planner", "wand"],
  ["stats", "Statistics", "chart"],
  ["settings", "Settings", "settings"],
];

const viewEl = document.getElementById("view");
let current = null;

/* ================= Theme ================= */
const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  const s = getState().settings;
  const dark = s.theme === "dark" || (s.theme === "system" && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.style.setProperty("--accent", ACCENTS[s.accent] || ACCENTS.violet);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0b0d12" : "#f6f7f9");
}
darkQuery.addEventListener?.("change", applyTheme);

/* ================= Navigation ================= */
function navLabel(id, label) {
  if (id !== "subjects") return label;
  const m = getState().settings.mode;
  return m === "professional" ? "Projects" : "Subjects";
}

function renderNav() {
  const items = NAV.map(([id, label, ic], i) => `
    <a href="#${id}" class="nav-item ${current === id ? "active" : ""}" data-route="${id}" title="${navLabel(id, label)} (${i + 1})">
      ${icon(id === "subjects" && getState().settings.mode === "professional" ? "briefcase" : ic, 20)}<span>${navLabel(id, label)}</span>
    </a>`).join("");
  document.getElementById("nav").innerHTML = items;
  document.getElementById("bottom-nav").innerHTML = items;
}

function route() {
  const id = location.hash.slice(1);
  return VIEWS[id] ? id : "dashboard";
}

function renderCurrent() {
  const view = VIEWS[current];
  try {
    view.render(viewEl);
  } catch (err) {
    console.error(err);
    viewEl.innerHTML = `<div class="empty"><div class="empty-icon">${icon("alert", 26)}</div><h3>Something went wrong on this page</h3>
      <p>Your data is safe. Try reloading — if it keeps happening, export a backup from Settings.</p>
      <button class="btn btn-primary" onclick="location.reload()">Reload</button></div>`;
  }
}

function go() {
  if (lock.blocksNavigation() && route() !== "timer") {
    history.replaceState(null, "", "#timer");
    toast("Focus lock is on — finish or end the session to leave the timer.");
  }
  const next = route();
  const changed = next !== current;
  current = next;
  renderNav();
  renderCurrent();
  if (changed) {
    viewEl.classList.remove("enter");
    void viewEl.offsetWidth; // restart the fade-in animation
    viewEl.classList.add("enter");
    window.scrollTo({ top: 0 });
    document.querySelector(".main")?.scrollTo?.({ top: 0 });
  }
  updateChrome(timer.snapshot());
  trackView(next, VIEWS[next].title);
}

// Give every view a way to redraw itself
Object.values(VIEWS).forEach((v) => (v.rerender = () => renderCurrent()));

/* ================= Shared actions (used by many screens) ================= */
const COMMON = {
  "edit-task": (el) => { const t = getState().tasks.find((x) => x.id === el.dataset.id); if (t) A.taskModal(t); },
  "toggle-task": (el) => A.toggleTask(el.dataset.id),
  "delete-task": (el) => A.deleteTask(el.dataset.id),
  "plan-today": (el) => A.togglePlanToday(el.dataset.id),
  "focus-task": (el) => A.focusOn({ taskId: el.dataset.id || "", subjectId: el.dataset.subject || "" }),
  "focus-subject": (el) => A.focusOn({ subjectId: el.dataset.id }),
  "add-subject": () => A.subjectModal(),
  "add-project": () => A.projectModal(),
  "edit-subject": (el) => { const s = getState().subjects.find((x) => x.id === el.dataset.id); if (s) (s.type === "project" ? A.projectModal : A.subjectModal)(s); },
  "delete-subject": (el) => A.deleteSubject(el.dataset.id),
  "add-event": (el) => A.eventModal(null, { type: el.dataset.type, date: el.dataset.date }),
  "edit-event": (el) => { const e = getState().events.find((x) => x.id === el.dataset.id); if (e) A.eventModal(e); },
  "start-plan": (el) => A.startPlanned(el.dataset.id),
};

// "Add a task for today" (dashboard) pre-ticks "Plan for today"
COMMON["add-task"] = (el) => {
  A.taskModal(null, { subjectId: el.dataset.subject || "" });
  if (el.dataset.today) setTimeout(() => { const c = document.querySelector('.modal input[name="today"]'); if (c) c.checked = true; }, 30);
};

viewEl.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el || !viewEl.contains(el)) return;
  const action = el.dataset.action;
  const view = VIEWS[current];
  if (el.tagName === "A" && el.getAttribute("href") === "#settings" && action === "jump") e.preventDefault();
  if (view.onClick?.(action, el, e)) return;
  if (COMMON[action]) {
    e.preventDefault();
    COMMON[action](el);
  }
});
viewEl.addEventListener("change", (e) => VIEWS[current].onChange?.(e.target, e));
viewEl.addEventListener("input", (e) => VIEWS[current].onInput?.(e.target, e));
viewEl.addEventListener("submit", (e) => VIEWS[current].onSubmit?.(e.target, e));

/* ================= Keyboard shortcuts ================= */
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const typing = e.target.closest("input, textarea, select, [contenteditable]");
  if (typing || document.querySelector(".modal-backdrop, .lock-overlay")) return;
  if (e.key === "Escape" && document.body.classList.contains("zen")) return toggleZen(false);
  if (lock.active() && (/^[1-8]$/.test(e.key) || e.key.toLowerCase() === "f")) return;
  if (/^[1-8]$/.test(e.key)) { location.hash = "#" + NAV[Number(e.key) - 1][0]; return; }
  if (e.key.toLowerCase() === "m") { toggleMusic(); return; }
  VIEWS[current].onKey?.(e);
});

/* ================= Live timer chrome: sidebar mini-timer + tab title ================= */
function updateChrome(snap) {
  const mini = document.getElementById("mini-timer");
  const active = snap.mode === "stopwatch" ? snap.swStatus !== "idle" : snap.status !== "idle";
  const running = snap.mode === "stopwatch" ? snap.swStatus === "running" : snap.status === "running";
  const time = snap.mode === "stopwatch" ? fmtClock(snap.swElapsed) : fmtClock(snap.remaining);
  const label = snap.mode === "stopwatch" ? "Stopwatch" : timer.PHASE_LABEL[snap.phase];
  if (mini) {
    mini.hidden = !active || current === "timer";
    mini.className = `mini-timer phase-${snap.mode === "stopwatch" ? "stopwatch" : snap.phase} ${running ? "running" : ""}`;
    mini.querySelector(".mt-time").textContent = time;
    mini.querySelector(".mt-label").textContent = running ? label : `${label} · paused`;
  }
  document.title = active ? `${time} · ${label} — Focus Studio` : `${VIEWS[current]?.title || ""} — Focus Studio`;
}

timer.on("tick", (snap) => {
  if (current === "timer") timerView.onTick(snap);
  updateChrome(snap);
});
timer.on("change", () => {
  if (current === "timer") renderCurrent();
});

/* ================= Focus guard: leaving the tab during focus ================= */
let awayDuringFocus = false;
document.addEventListener("visibilitychange", () => {
  const t = timer.T();
  const focusing = t.mode === "pomodoro" && t.phase === "focus" && t.status === "running";
  if (document.hidden) {
    flush();
    // With focus lock on, the lock handles leaving (and counts it as a lock break)
    if (focusing && getState().settings.tabAwayDistraction && !lock.active()) { awayDuringFocus = true; timer.addDistraction(); }
  } else if (awayDuringFocus) {
    awayDuringFocus = false;
    if (focusing) toast("Welcome back — leaving the tab counted as a distraction.");
  }
});
window.addEventListener("pagehide", flush);

/* ================= Event reminders (meetings, exams…) ================= */
function checkReminders() {
  const st = getState();
  const now = Date.now();
  for (const e of st.events) {
    if (e.remind === "" || e.remind == null || st.notified.includes(e.id)) continue;
    const [h, m] = (e.time || "09:00").split(":").map(Number);
    const at = new Date(e.date + "T00:00:00");
    at.setHours(h, m, 0, 0);
    const remindAt = at.getTime() - Number(e.remind) * 60000;
    if (now >= remindAt && now < at.getTime() + 3600000) {
      const when = Number(e.remind) === 0 ? "now" : Number(e.remind) >= 1440 ? "tomorrow" : `in ${e.remind} minutes`;
      notify(`Reminder: ${e.title}`, `Starts ${when}${e.time ? ` (${e.time})` : ""}.`);
      toast(`Reminder: ${e.title} starts ${when}.`, { type: "info", duration: 8000 });
      update((s) => s.notified.push(e.id), { silent: true });
    }
  }
}

/* ================= Music panel (Spotify embed) =================
   Spotify's official embed player — no API key needed. Signed-in Spotify
   users get full tracks; otherwise Spotify plays 30-second previews. */
const PICKS = [
  ["Deep Focus", "https://open.spotify.com/playlist/37i9dQZF1DWZeKCadgRdKQ"],
  ["Lofi Beats", "https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn"],
  ["Peaceful Piano", "https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO"],
];

export function spotifyEmbed(url) {
  if (!url) return null;
  const m = url.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?(playlist|album|track|artist|episode|show)\/([A-Za-z0-9]+)/i)
    || url.match(/spotify:(playlist|album|track|artist|episode|show):([A-Za-z0-9]+)/i);
  return m ? `https://open.spotify.com/embed/${m[1].toLowerCase()}/${m[2]}?utm_source=generator` : null;
}

const music = document.getElementById("music-panel");
let editingMusic = false;

function renderMusic() {
  const url = getState().settings.spotify;
  const embed = spotifyEmbed(url);
  const body = music.querySelector(".music-body");
  const iframe = body.querySelector("iframe");
  if (embed && !editingMusic) {
    if (iframe && iframe.dataset.src === embed) return; // don't reload — keeps the music playing
    body.innerHTML = `<iframe data-src="${embed}" src="${embed}" width="100%" height="352" frameborder="0" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="Spotify player"></iframe>
      <div class="music-actions"><button class="btn btn-ghost btn-sm" data-music="edit">${icon("link", 13)} Change playlist</button></div>`;
  } else {
    body.innerHTML = `
      <p class="muted small">Paste a Spotify playlist, album or track link. It keeps playing while you use the rest of the app.</p>
      <form class="music-form" data-music="form">
        <input name="url" placeholder="https://open.spotify.com/playlist/…" value="${esc(url || "")}" aria-label="Spotify link">
        <button class="btn btn-primary btn-sm">Play</button>
      </form>
      <div class="music-picks"><span class="muted tiny">Quick picks</span>${PICKS.map(([n, u]) => `<button class="chip-btn" data-music="pick" data-url="${u}">${n}</button>`).join("")}</div>
      <p class="muted tiny">In Spotify: Share → Copy link. Log in to Spotify in this browser for full songs.</p>
      ${url ? `<button class="btn btn-ghost btn-sm" data-music="cancel">Cancel</button>` : ""}`;
  }
}

function toggleMusic(force) {
  const open = force ?? music.classList.contains("closed");
  music.classList.toggle("closed", !open);
  document.querySelectorAll("[data-music-toggle]").forEach((b) => b.classList.toggle("is-on", open));
  if (open) renderMusic();
}
document.addEventListener("music:toggle", () => toggleMusic());
document.querySelectorAll("[data-music-toggle]").forEach((b) => b.addEventListener("click", () => toggleMusic()));
music.querySelector("[data-music-close]").addEventListener("click", () => toggleMusic(false));
music.addEventListener("click", (e) => {
  const b = e.target.closest("[data-music]");
  if (!b) return;
  if (b.dataset.music === "edit") { editingMusic = true; renderMusic(); }
  if (b.dataset.music === "cancel") { editingMusic = false; renderMusic(); }
  if (b.dataset.music === "pick") { editingMusic = false; update((s) => (s.settings.spotify = b.dataset.url), { silent: true }); renderMusic(); }
});
music.addEventListener("submit", (e) => {
  e.preventDefault();
  const url = e.target.url.value.trim();
  if (!spotifyEmbed(url)) { toast("That doesn't look like a Spotify link. In Spotify, use Share → Copy link.", { type: "error", duration: 6000 }); return; }
  editingMusic = false;
  update((s) => (s.settings.spotify = url), { silent: true });
  renderMusic();
});

/* ================= Start up ================= */
function start() {
  setErrorHandler((msg) => toast(msg, { type: "error", duration: 7000 }));
  const { error } = load();
  if (error === "unavailable") toast("Your browser is blocking storage, so data won't be saved after you close this tab.", { type: "error", duration: 9000 });
  if (error === "corrupt") toast("Saved data was damaged and has been reset. A backup copy was kept in your browser.", { type: "error", duration: 9000 });

  // Ambient sounds can't autoplay after a reload, so start with them off
  update((s) => Object.keys(s.settings.ambient).forEach((k) => (s.settings.ambient[k] = 0)), { silent: true });

  applyTheme();
  subscribe(() => { applyTheme(); renderNav(); renderCurrent(); });
  window.addEventListener("hashchange", go);
  lock.init();
  go();
  timer.startTicker();
  checkReminders();
  setInterval(checkReminders, 20000);

  // Midnight rollover: redraw so "today" moves on
  let day = todayKey();
  setInterval(() => { if (todayKey() !== day) { day = todayKey(); renderCurrent(); } }, 60000);

  if (!getState().settings.onboarded) setTimeout(A.onboarding, 300);
}

start();
