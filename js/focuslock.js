// focuslock.js — "Focus lock": while a focus session runs, the app goes
// fullscreen on the timer, grabs the keyboard where the browser allows it
// (Keyboard Lock API, Chromium only), and watches for you leaving.
//
// What a web page CAN'T do: stop Alt+Tab / Cmd+Tab, the Windows key, other
// apps, phone notifications, or closing the browser. So instead of pretending
// to block, we detect: leaving the tab, the window losing focus, leaving
// fullscreen, reloading or closing. Each one is a "lock break":
//   penalty "pause" (default) — the timer pauses until you come back;
//   penalty "flag"            — the timer keeps going, but time away isn't counted
//                               and the session is flagged with the number of breaks.
// Either way a session can't keep running "clean" while you're elsewhere.

import { getState, update, flush } from "./storage.js";
import { icon } from "./icons.js";
import { toast, notify, confirmBox } from "./ui.js";
import * as timer from "./timer.js";
import { fmtClock, esc } from "./utils.js";

const fsSupported = () => Boolean(document.fullscreenEnabled && document.documentElement.requestFullscreen);
export const keyboardLockSupported = () => Boolean(navigator.keyboard?.lock);

let releasing = false; // we're exiting fullscreen ourselves, not a lock break
let overlay = null;
let intro = null;
const INTRO_MS = 6000;

export const enabled = () => Boolean(getState().settings.focusLock);
export const active = () => Boolean(timer.T().lock.on);
const penalty = () => (getState().settings.lockPenalty === "flag" ? "flag" : "pause");

/* ---------------- Engage / release ---------------- */

async function enterFullscreen() {
  if (!fsSupported()) return true;
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    try { await navigator.keyboard?.lock?.(); } catch { /* not allowed here */ }
    return true;
  } catch {
    return false; // needs a click (e.g. a focus block that auto-started)
  }
}

function engage() {
  const l = timer.T().lock;
  l.on = true;
  update(() => {}, { silent: true });
  document.body.classList.add("zen", "locked");
  if (location.hash !== "#timer") location.hash = "#timer";
  enterFullscreen().then((ok) => {
    if (!ok && timer.isFocusRunning()) {
      pauseTimer();
      showOverlay("gate");
    } else {
      showIntro();
    }
  });
}

/* ---------------- "Why did the screen change?" message ---------------- */

function showIntro() {
  hideIntro();
  const pause = penalty() === "pause";
  intro = document.createElement("div");
  intro.className = "lock-intro";
  intro.setAttribute("role", "status");
  intro.setAttribute("aria-live", "polite");
  intro.style.setProperty("--intro-ms", `${INTRO_MS}ms`);
  intro.innerHTML = `
    <div class="lock-intro-icon">${icon("lock", 16)}</div>
    <div>
      <strong>Focus mode is on</strong>
      <p>You stay on this page until the session ends. ${pause ? "Leaving the tab, the window or fullscreen pauses the timer." : "If you leave the tab, the window or fullscreen, the time away isn't counted."}</p>
      <p class="muted tiny">Turn this off in Settings → Timer → Focus lock.</p>
    </div>
    <span class="lock-intro-bar" aria-hidden="true"></span>`;
  document.body.appendChild(intro);
  const el = intro;
  setTimeout(() => {
    el.classList.add("leaving");
    setTimeout(() => { el.remove(); if (intro === el) intro = null; }, 400);
  }, INTRO_MS);
}

function hideIntro() {
  intro?.remove();
  intro = null;
}

export function release() {
  const l = timer.T().lock;
  if (!l.on) return;
  Object.assign(l, { on: false, violations: 0, awayMs: 0, awaySince: null, pausedAt: null, reason: "" });
  update(() => {}, { silent: true });
  document.body.classList.remove("locked", "zen");
  hideOverlay();
  hideIntro();
  try { navigator.keyboard?.unlock?.(); } catch { /* ignore */ }
  if (document.fullscreenElement) {
    releasing = true;
    document.exitFullscreen?.().catch(() => {}).finally(() => (releasing = false));
  }
}

function pauseTimer() {
  const t = timer.T();
  if (t.mode === "stopwatch") timer.swPause(); else timer.pause();
}
function resumeTimer() {
  const t = timer.T();
  if (t.mode === "stopwatch") timer.swStart(); else timer.start();
}

/** Keep the lock in step with the timer: on while a focus block runs, off afterwards */
function sync() {
  const l = timer.T().lock;
  if (l.on && !timer.inFocusSession()) return release();
  if (!l.on && enabled() && timer.isFocusRunning()) return engage();
  // Resumed after a manual pause while out of fullscreen -> go back in
  if (l.on && timer.isFocusRunning() && fsSupported() && !document.fullscreenElement && !overlay) {
    document.body.classList.add("zen", "locked");
    enterFullscreen().then((ok) => { if (!ok) { pauseTimer(); showOverlay("gate"); } });
  }
}

/* ---------------- Lock breaks ---------------- */

function lockBreak(reason) {
  const t = timer.T();
  const l = t.lock;
  if (!l.on || !timer.isFocusRunning() || overlay || l.awaySince || l.pausedAt) return;
  l.violations += 1;
  l.reason = reason;
  if (penalty() === "pause") {
    l.pausedAt = Date.now(); // display only: the timer itself is paused
    pauseTimer();
  } else {
    l.awaySince = Date.now();
    timer.notifyChange();
  }
  flush();
  showOverlay("away");
  if (document.hidden) notify("Focus session interrupted", penalty() === "pause" ? "Your session is paused. Come back to continue." : "Time away won't count. Come back to your session.");
}

async function comeBack() {
  const ok = await enterFullscreen();
  if (!ok && fsSupported()) { toast("Fullscreen was blocked. Click the button again.", { type: "error" }); return; }
  const l = timer.T().lock;
  if (l.awaySince) { l.awayMs += Date.now() - l.awaySince; l.awaySince = null; }
  const fromGate = overlay?.dataset.kind === "gate";
  const wasPausedByLock = Boolean(l.pausedAt) || fromGate;
  l.pausedAt = null;
  l.reason = "";
  hideOverlay();
  document.body.classList.add("zen", "locked");
  if (wasPausedByLock && !timer.isFocusRunning()) resumeTimer(); else timer.notifyChange();
  if (fromGate) showIntro();
}

/** End the session from inside the lock (time done so far is kept, like Skip) */
export async function endSession() {
  const ok = await confirmBox("Your focus time so far is saved (if it's over a minute), along with any lock breaks.", { title: "End this focus session?", confirmText: "End session", danger: false });
  if (!ok) return;
  const l = timer.T().lock;
  if (l.awaySince) { l.awayMs += Date.now() - l.awaySince; l.awaySince = null; }
  l.pausedAt = null;
  hideOverlay();
  if (timer.T().mode === "stopwatch") timer.swStop(); else timer.skip();
  release();
}

/* ---------------- Overlay ---------------- */

const REASONS = {
  hidden: "You switched tab or minimised the window.",
  blur: "The window lost focus (another app or window took over).",
  fullscreen: "You left fullscreen.",
  reload: "The page was reloaded or closed.",
};

function overlayHtml(kind) {
  const l = timer.T().lock;
  if (kind === "gate") return `
    <div class="lock-card">
      <div class="lock-icon">${icon("lock", 26)}</div>
      <h2>Focus lock is on</h2>
      <p class="muted">Your browser needs a click before it can go fullscreen. The timer waits until you're in.</p>
      <div class="lock-actions"><button class="btn btn-primary" data-lock="back">${icon("expand", 15)} Enter focus lock</button>
      <button class="btn btn-ghost" data-lock="end">End session</button></div>
    </div>`;
  const pause = penalty() === "pause";
  return `
    <div class="lock-card">
      <div class="lock-icon warn">${icon("alert", 26)}</div>
      <h2>${pause ? "Session paused" : "You left your focus session"}</h2>
      <p>${esc(REASONS[l.reason] || REASONS.blur)}</p>
      <div class="lock-stats">
        <div><strong data-lock-away>0:00</strong><span>away</span></div>
        <div><strong>${l.violations}</strong><span>lock break${l.violations === 1 ? "" : "s"} this session</span></div>
      </div>
      <p class="muted small">${pause ? "The timer stopped the moment you left and resumes when you come back." : "The timer kept running, but time away is taken off this session and it's flagged."}</p>
      <div class="lock-actions"><button class="btn btn-primary" data-lock="back">${icon("play", 14)} Back to focus</button>
      <button class="btn btn-ghost" data-lock="end">End session</button></div>
    </div>`;
}

function showOverlay(kind) {
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.className = "lock-overlay";
    overlay.setAttribute("role", "alertdialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.addEventListener("click", (e) => {
      const b = e.target.closest("[data-lock]");
      if (b?.dataset.lock === "back") comeBack();
      if (b?.dataset.lock === "end") endSession();
    });
    document.body.appendChild(overlay);
  }
  overlay.dataset.kind = kind;
  overlay.innerHTML = overlayHtml(kind);
  tickOverlay();
  setTimeout(() => overlay?.querySelector("[data-lock=back]")?.focus(), 30);
}

function hideOverlay() {
  overlay?.remove();
  overlay = null;
}

function tickOverlay() {
  const el = overlay?.querySelector("[data-lock-away]");
  if (!el) return;
  const l = timer.T().lock;
  const since = l.pausedAt || l.awaySince;
  el.textContent = fmtClock(since ? Date.now() - since : 0);
}

/** Small status line for the timer page while locked */
export function statusHtml(snap) {
  if (!snap.lock.on) return "";
  const away = snap.lock.awayMs > 0 ? ` · ${fmtClock(snap.lock.awayMs)} not counted` : "";
  return `${icon("lock", 13)} Focus lock · ${snap.lock.violations} break${snap.lock.violations === 1 ? "" : "s"}${away}`;
}

/* ---------------- Wiring ---------------- */

export function init() {
  timer.on("change", sync);
  timer.on("tick", tickOverlay);

  document.addEventListener("visibilitychange", () => { if (document.hidden) lockBreak("hidden"); });
  window.addEventListener("blur", () => {
    // Clicking into the Spotify player moves focus to its iframe — still on the page
    setTimeout(() => {
      if (document.activeElement?.tagName === "IFRAME" && !document.hidden) return;
      lockBreak("blur");
    }, 0);
  });
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && !releasing && active()) lockBreak("fullscreen");
  });
  window.addEventListener("beforeunload", (e) => {
    if (!active() || !timer.inFocusSession()) return;
    e.preventDefault();
    e.returnValue = ""; // browsers show their own "Leave site?" message
  });
  window.addEventListener("pagehide", () => { if (active()) { lockBreak("reload"); flush(); } });

  // Reopened mid-session (reload, crash, closed tab): that's a lock break too
  const l = timer.T().lock;
  if (l.on) {
    if (!timer.inFocusSession()) { release(); return; }
    document.body.classList.add("zen", "locked");
    if (timer.isFocusRunning()) {
      if (!l.awaySince) lockBreak("reload");
      else showOverlay("away");
    } else if (l.pausedAt || l.awaySince) {
      showOverlay("away");
    }
  }
}

/** The app's router asks this before leaving the timer page */
export function blocksNavigation() {
  return active() && timer.inFocusSession();
}
