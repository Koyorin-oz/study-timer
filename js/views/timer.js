// views/timer.js — the main timer screen (Pomodoro + stopwatch), ambient sounds,
// task linking, session notes and full-screen focus mode.

import { getState, update } from "../storage.js";
import { icon } from "../icons.js";
import { PRESETS, AMBIENT } from "../data.js";
import { setAmbient } from "../sound.js";
import { subjectSelect, toast, confirmBox } from "../ui.js";
import { card } from "../components.js";
import * as timer from "../timer.js";
import * as lock from "../focuslock.js";
import { esc, fmtClock, todayKey } from "../utils.js";

const R = 140; // ring radius
const C = 2 * Math.PI * R;

function controlsHtml(snap) {
  if (snap.mode === "stopwatch") {
    const running = snap.swStatus === "running";
    return `
      <button class="ctrl" data-action="sw-stop" title="Stop & save" ${snap.swStatus === "idle" ? "disabled" : ""}>${icon("stop", 20)}</button>
      <button class="ctrl ctrl-main" data-action="sw-toggle" aria-label="${running ? "Pause" : "Start"}">${icon(running ? "pause" : "play", 30)}</button>
      <button class="ctrl" data-action="distraction" title="Log a distraction (D)">${icon("eye", 20)}<span class="ctrl-badge">${snap.distractions}</span></button>`;
  }
  const running = snap.status === "running";
  const label = running ? "Pause" : snap.status === "paused" ? "Resume" : "Start";
  return `
    <button class="ctrl" data-action="reset" title="Reset (R)">${icon("reset", 20)}</button>
    <button class="ctrl ctrl-main" data-action="toggle" aria-label="${label}">${icon(running ? "pause" : "play", 30)}</button>
    <button class="ctrl" data-action="skip" title="Skip to next (S)">${icon("skip", 20)}</button>`;
}

function phaseTabs(snap) {
  if (snap.mode === "stopwatch") return "";
  return `<div class="phase-tabs" role="tablist">
    ${Object.entries(timer.PHASE_LABEL).map(([k, v]) => `<button role="tab" class="${snap.phase === k ? "active" : ""}" data-action="phase" data-phase="${k}">${v}</button>`).join("")}
  </div>`;
}

function sessionDots(snap) {
  if (snap.mode === "stopwatch") return `<p class="session-count">Stopwatch · counts up</p>`;
  const inCycle = snap.cycle % snap.longEvery;
  const dots = Array.from({ length: snap.longEvery }, (_, i) => `<span class="sdot ${i < inCycle ? "done" : ""} ${i === inCycle && snap.phase === "focus" ? "current" : ""}"></span>`).join("");
  const today = getState().sessions.filter((s) => s.date === todayKey() && s.kind === "focus" && s.completed).length;
  return `<div class="session-count"><span class="sdots">${dots}</span><span>Session ${inCycle + 1} of ${snap.longEvery} · ${today} today</span></div>`;
}

function ambientCard() {
  const vols = getState().settings.ambient;
  return card("Ambient sounds", `
    <div class="ambient">${Object.entries(AMBIENT).map(([k, a]) => `
      <div class="amb ${vols[k] > 0 ? "on" : ""}">
        <button class="amb-btn" data-action="ambient" data-sound="${k}" aria-pressed="${vols[k] > 0}">${icon(a.icon, 18)}<span>${a.label}</span></button>
        <input type="range" min="0" max="1" step="0.05" value="${vols[k]}" data-sound="${k}" class="amb-range" aria-label="${a.label} volume">
      </div>`).join("")}
    </div>
    <p class="muted tiny">Generated live in your browser. Mix as many as you like.</p>`, { iconName: "volume" });
}

function linkCard() {
  const t = timer.T();
  const tasks = getState().tasks.filter((x) => !x.done && (!t.subjectId || x.subjectId === t.subjectId));
  const planned = t.planId && getState().plan.find((p) => p.id === t.planId);
  return card("Working on", `
    ${planned ? `<p class="plan-link">${icon("wand", 14)}<span>Planned session: <strong>${esc(planned.title)}</strong> · ${esc(planned.start)}</span></p>` : ""}
    <label class="field"><span>Subject / project</span>${subjectSelect("link-subject", t.subjectId)}</label>
    <label class="field"><span>Task</span><select id="link-task" name="link-task">
      <option value="">No specific task</option>
      ${tasks.map((x) => `<option value="${x.id}" ${x.id === t.taskId ? "selected" : ""}>${esc(x.title)}</option>`).join("")}
    </select></label>
    <label class="field"><span>Session notes</span><textarea id="session-note" rows="3" placeholder="What will you get done? Anything to remember?">${esc(t.note)}</textarea></label>`, { iconName: "target" });
}

function presetsHtml() {
  const s = getState().settings;
  return `<div class="presets">
    ${Object.entries(PRESETS).map(([k, p]) => `<button class="preset ${s.preset === k ? "active" : ""}" data-action="preset" data-preset="${k}"><strong>${p.label}</strong><span>${p.hint}</span></button>`).join("")}
    <button class="preset ${s.preset === "custom" ? "active" : ""}" data-action="custom-times"><strong>Custom</strong><span>${s.preset === "custom" ? `${s.focus} / ${s.short}` : "Your own"}</span></button>
  </div>`;
}

export default {
  id: "timer",
  title: "Timer",
  render(el) {
    const snap = timer.snapshot();
    el.innerHTML = `
      <div class="timer-layout">
        <section class="timer-stage card phase-${snap.mode === "stopwatch" ? "stopwatch" : snap.phase}">
          <div class="stage-top">
            <div class="mode-switch">
              <button class="${snap.mode === "pomodoro" ? "active" : ""}" data-action="mode" data-mode="pomodoro">Pomodoro</button>
              <button class="${snap.mode === "stopwatch" ? "active" : ""}" data-action="mode" data-mode="stopwatch">Stopwatch</button>
            </div>
            <div class="stage-tools">
              <button class="icon-btn lock-toggle ${getState().settings.focusLock ? "is-on" : ""}" data-action="focus-lock" title="Focus lock: ${getState().settings.focusLock ? "on" : "off"}" aria-pressed="${getState().settings.focusLock}">${icon(getState().settings.focusLock ? "lock" : "unlock")}<span>Lock</span></button>
              <button class="icon-btn" data-action="music" title="Music (Spotify)">${icon("music")}</button>
              <button class="icon-btn" data-action="fullscreen" title="Full-screen focus (F)">${icon("expand")}</button>
            </div>
          </div>
          ${phaseTabs(snap)}
          <div class="dial">
            <svg viewBox="0 0 320 320" class="dial-svg">
              <circle cx="160" cy="160" r="${R}" class="dial-track"/>
              <circle cx="160" cy="160" r="${R}" class="dial-fill" id="dial-fill" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 160 160)"/>
            </svg>
            <div class="dial-center">
              <span class="dial-phase" id="dial-phase">${snap.mode === "stopwatch" ? "Stopwatch" : timer.PHASE_LABEL[snap.phase]}</span>
              <span class="dial-time" id="dial-time">00:00</span>
              <span class="dial-sub" id="dial-sub"></span>
            </div>
          </div>
          ${sessionDots(snap)}
          <div class="controls">${controlsHtml(snap)}</div>
          <p class="lock-status" id="lock-status" aria-live="polite"></p>
          ${getState().settings.focusLock ? `<p class="lock-hint muted tiny">${icon("lock", 12)} Focus lock is on: starting a focus session goes fullscreen${lock.keyboardLockSupported() ? " and captures the keyboard" : ""}. Leaving the tab, the window or fullscreen ${getState().settings.lockPenalty === "flag" ? "flags the session and takes the time away off" : "pauses the session"}. Browsers can't block Alt+Tab or other apps; they can only detect them.</p>` : ""}
          ${snap.mode === "pomodoro" ? `
            <div class="stage-foot">
              <button class="btn btn-ghost btn-sm" data-action="distraction" title="Log a distraction (D)">${icon("eye", 15)} Distracted <span class="badge">${snap.distractions}</span></button>
              <button class="btn btn-ghost btn-sm zen-exit" data-action="fullscreen">${icon("shrink", 15)} Exit focus mode</button>
              <button class="btn btn-ghost btn-sm lock-end" data-action="lock-end">${icon("stop", 13)} End session</button>
            </div>` : `<div class="stage-foot"><button class="btn btn-ghost btn-sm zen-exit" data-action="fullscreen">${icon("shrink", 15)} Exit focus mode</button><button class="btn btn-ghost btn-sm lock-end" data-action="lock-end">${icon("stop", 13)} End session</button></div>`}
          ${snap.mode === "pomodoro" ? presetsHtml() : ""}
          <p class="lock-banner">${icon("alert", 12)} ${getState().settings.lockPenalty === "flag" ? "Leaving this screen flags the session and time away isn't counted." : "Leaving this screen pauses the session."} Browsers can't block Alt+Tab, they only detect it.${lock.keyboardLockSupported() ? " Hold Esc to leave fullscreen." : ""}</p>
          <p class="kbd-hint muted tiny">Shortcuts: <kbd>Space</kbd> start/pause · <kbd>R</kbd> reset · <kbd>S</kbd> skip · <kbd>D</kbd> distraction · <kbd>F</kbd> focus mode</p>
        </section>
        <aside class="timer-side">
          ${linkCard()}
          ${ambientCard()}
        </aside>
      </div>`;
    this.onTick(snap);
  },

  /** Called 4× a second — only touches the few elements that change */
  onTick(snap) {
    const time = document.getElementById("dial-time");
    if (!time) return;
    const fill = document.getElementById("dial-fill");
    const sub = document.getElementById("dial-sub");
    const ls = document.getElementById("lock-status");
    if (ls) ls.innerHTML = lock.statusHtml(snap);
    if (snap.mode === "stopwatch") {
      time.textContent = fmtClock(snap.swElapsed);
      fill.style.strokeDashoffset = C * (1 - ((snap.swElapsed % 3600000) / 3600000));
      sub.textContent = snap.swStatus === "running" ? "Focusing" : snap.swStatus === "paused" ? "Paused" : "Ready";
    } else {
      time.textContent = fmtClock(snap.remaining);
      fill.style.strokeDashoffset = C * (1 - snap.progress);
      sub.textContent = snap.status === "running"
        ? `Ends ${new Date(Date.now() + snap.remaining).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`
        : snap.status === "paused" ? "Paused" : "Ready";
    }
  },

  onClick(action, target) {
    const s = getState().settings;
    switch (action) {
      case "toggle": timer.toggle(); break;
      case "reset": timer.reset(); break;
      case "skip": timer.skip(); break;
      case "phase": {
        const t = timer.T();
        const phase = target.dataset.phase;
        if (phase === t.phase && t.status === "idle") break;
        if (t.phase === "focus" && t.status !== "idle" && t.duration - timer.remainingMs() >= 60000) {
          confirmBox("This focus session hasn't finished, so it won't be saved. Use Skip instead to keep the time you've done.", { title: "Switch phase?", confirmText: "Switch anyway" })
            .then((ok) => ok && timer.setPhase(phase));
        } else timer.setPhase(phase);
        break;
      }
      case "mode": timer.setMode(target.dataset.mode); break;
      case "sw-toggle": timer.T().sw.status === "running" ? timer.swPause() : timer.swStart(); break;
      case "sw-stop": timer.swStop(); break;
      case "distraction":
        timer.addDistraction();
        toast("Distraction logged. Back to it.");
        break;
      case "preset": {
        const p = PRESETS[target.dataset.preset];
        update((st) => Object.assign(st.settings, { preset: target.dataset.preset, focus: p.focus, short: p.short, long: p.long }));
        timer.syncDurations();
        if (timer.T().status !== "idle") toast("New times apply from the next session.");
        break;
      }
      case "custom-times": location.hash = "#settings"; setTimeout(() => document.getElementById("set-timer")?.scrollIntoView({ behavior: "smooth" }), 80); break;
      case "fullscreen": toggleZen(); break;
      case "lock-end": lock.endSession(); break;
      case "focus-lock": {
        const on = !s.focusLock;
        update((st) => (st.settings.focusLock = on));
        toast(on ? "Focus lock on. It kicks in when a focus session starts." : "Focus lock off.", { type: on ? "success" : "info" });
        if (on && timer.isFocusRunning()) timer.notifyChange(); // engage now, during this click
        break;
      }
      case "music": document.dispatchEvent(new CustomEvent("music:toggle")); break;
      case "ambient": {
        const k = target.dataset.sound;
        const v = s.ambient[k] > 0 ? 0 : 0.5;
        update((st) => (st.settings.ambient[k] = v));
        setAmbient(k, v);
        break;
      }
      default: return false;
    }
    return true;
  },

  onChange(target) {
    if (target.id === "link-subject") {
      timer.linkTo({ subjectId: target.value, taskId: "" });
      update(() => {}); // redraw to filter the task list
    } else if (target.id === "link-task") {
      const task = getState().tasks.find((t) => t.id === target.value);
      timer.linkTo({ taskId: target.value, ...(task && task.subjectId ? { subjectId: task.subjectId } : {}) });
      if (task?.subjectId) update(() => {});
    }
  },

  onInput(target) {
    if (target.id === "session-note") timer.setNote(target.value);
    if (target.classList.contains("amb-range")) {
      const k = target.dataset.sound, v = Number(target.value);
      update((st) => (st.settings.ambient[k] = v), { silent: true });
      setAmbient(k, v);
      target.closest(".amb").classList.toggle("on", v > 0);
    }
  },

  onKey(e) {
    const k = e.key.toLowerCase();
    const sw = timer.T().mode === "stopwatch";
    if (k === " ") { e.preventDefault(); sw ? this.onClick("sw-toggle") : timer.toggle(); }
    else if (k === "r" && !sw) timer.reset();
    else if (k === "s" && !sw) timer.skip();
    else if (k === "d") this.onClick("distraction");
    else if (k === "f") toggleZen();
    else return false;
    return true;
  },
};

/* Full-screen "zen" focus mode: hides everything except the timer */
export function toggleZen(force) {
  const on = force ?? !document.body.classList.contains("zen");
  if (!on && lock.active()) return; // the lock owns fullscreen until the session ends
  document.body.classList.toggle("zen", on);
  try {
    if (on && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    if (!on && document.fullscreenElement) document.exitFullscreen?.();
  } catch { /* not supported (e.g. iPhone) — zen layout still works */ }
}

document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement && !lock.active()) document.body.classList.remove("zen");
});
