// views/settings.js — every preference in one place. Changes save instantly.

import { getState, update, exportJSON, importJSON, resetAll, setCustomSound, getCustomSound, getAiKey, setAiKey } from "../storage.js";
import { icon } from "../icons.js";
import { ACCENTS, PRESETS, SOUNDS, QUALIFICATIONS } from "../data.js";
import { playAlarm } from "../sound.js";
import { toast, confirmBox, requestNotifications, selectOptions } from "../ui.js";
import { pageHeader } from "../components.js";
import { loadSampleData } from "../actions.js";
import { exportCsv } from "./stats.js";
import { exportIcs } from "./calendar.js";
import * as timer from "../timer.js";
import { PROVIDERS, testConnection } from "../ai.js";
import { keyboardLockSupported } from "../focuslock.js";
import { esc, download, todayKey, clamp } from "../utils.js";

const row = (label, hint, control) => `
  <div class="set-row"><div class="set-label"><strong>${label}</strong>${hint ? `<span>${hint}</span>` : ""}</div><div class="set-control">${control}</div></div>`;
const toggle = (key, on) => `<input type="checkbox" class="switch" data-set="${key}" ${on ? "checked" : ""} aria-label="${key}">`;
const number = (key, val, min, max, unit) => `<div class="num"><input type="number" data-set="${key}" value="${val}" min="${min}" max="${max}" inputmode="numeric"><span>${unit}</span></div>`;
const section = (id, title, iconName, body) => `<section class="card set-section" id="${id}"><h2>${icon(iconName, 17)}${title}</h2>${body}</section>`;

export default {
  id: "settings",
  title: "Settings",
  render(el) {
    const s = getState().settings;
    const hasCustom = Boolean(getCustomSound());
    const notifState = "Notification" in window ? Notification.permission : "unsupported";
    el.innerHTML = `
      ${pageHeader("Settings", "Changes are saved automatically on this device.")}
      <nav class="set-nav">
        ${[["set-look", "Appearance"], ["set-timer", "Timer"], ["set-sound", "Sounds"], ["set-goals", "Goals"], ["set-ai", "AI planner"], ["set-mode", "Study / work"], ["set-data", "Data"]].map(([id, l]) => `<a href="#settings" data-action="jump" data-id="${id}">${l}</a>`).join("")}
      </nav>
      <div class="settings">
        ${section("set-look", "Appearance", "sun", `
          ${row("Theme", "", `<div class="segmented small">${[["system", "System"], ["light", "Light"], ["dark", "Dark"]].map(([k, l]) => `<button class="${s.theme === k ? "active" : ""}" data-action="theme" data-v="${k}">${l}</button>`).join("")}</div>`)}
          ${row("Accent colour", "", `<div class="accent-picker">${Object.entries(ACCENTS).map(([k, c]) => `<button class="accent-dot ${s.accent === k ? "active" : ""}" style="--c:${c}" data-action="accent" data-v="${k}" aria-label="${k}" title="${k}"></button>`).join("")}</div>`)}
        `)}
        ${section("set-timer", "Timer", "timer", `
          ${row("Preset", "Or set your own times below", `<div class="segmented small wrap">${Object.entries(PRESETS).map(([k, p]) => `<button class="${s.preset === k ? "active" : ""}" data-action="preset" data-v="${k}">${p.hint}</button>`).join("")}<button class="${s.preset === "custom" ? "active" : ""}" disabled>Custom</button></div>`)}
          ${row("Focus length", "", number("focus", s.focus, 1, 180, "min"))}
          ${row("Short break", "", number("short", s.short, 1, 60, "min"))}
          ${row("Long break", "", number("long", s.long, 1, 90, "min"))}
          ${row("Long break after", "Number of focus sessions", number("longEvery", s.longEvery, 2, 12, "sessions"))}
          ${row("Auto-start breaks", "Start the break as soon as focus ends", toggle("autoStartBreaks", s.autoStartBreaks))}
          ${row("Auto-start focus", "Start the next session when a break ends", toggle("autoStartFocus", s.autoStartFocus))}
          ${row("Focus guard", "Leaving this tab during focus counts as a distraction", toggle("tabAwayDistraction", s.tabAwayDistraction))}
          ${row(`${icon("lock", 14, "inline-icon")} Focus lock`, `Turns on by itself when a focus session starts: fullscreen on the timer${keyboardLockSupported() ? ", with the keyboard captured" : ""}, and you can't open other pages of the app until it ends.`, toggle("focusLock", s.focusLock))}
          ${row("If you leave a locked session", s.lockPenalty === "flag" ? "Timer keeps going, time away is taken off and the session is flagged" : "Timer pauses until you come back", `<div class="segmented small">${[["pause", "Pause"], ["flag", "Flag & deduct"]].map(([k, l]) => `<button class="${s.lockPenalty === k ? "active" : ""}" data-action="lock-penalty" data-v="${k}">${l}</button>`).join("")}</div>`)}
          <p class="muted tiny set-note">${icon("alert", 12)} Web pages can't block Alt+Tab, Cmd+Tab, the Windows key or other apps. Focus lock detects leaving the tab, the window or fullscreen (and reloads) and applies the rule above, so time spent elsewhere never counts.</p>
          ${row("Stopwatch break reminder", "Remind me to rest after (0 = off)", number("breakReminder", s.breakReminder, 0, 240, "min"))}
        `)}
        ${section("set-sound", "Sounds & notifications", "bell", `
          ${row("Alarm sound", "", `<div class="inline"><select data-set="sound">${selectOptions(SOUNDS, s.sound)}</select><button class="btn btn-ghost btn-sm" data-action="preview">${icon("play", 13)} Test</button></div>`)}
          ${row("Custom sound", hasCustom ? "Uploaded ✓ — choose “Custom” above to use it" : "MP3/WAV/OGG under 1.5 MB", `<div class="inline">
            <label class="btn btn-ghost btn-sm file-btn">${icon("upload", 13)} Upload<input type="file" accept="audio/*" id="sound-file" hidden></label>
            ${hasCustom ? `<button class="btn btn-ghost btn-sm" data-action="remove-sound">Remove</button>` : ""}</div>`)}
          ${row("Volume", "", `<input type="range" min="0" max="1" step="0.05" value="${s.volume}" data-set="volume" class="range">`)}
          ${row("Desktop notifications", notifState === "denied" ? "Blocked in your browser — allow them in site settings" : notifState === "unsupported" ? "Not supported in this browser" : "Get alerts when sessions end and before meetings", toggle("notifications", s.notifications && notifState === "granted"))}
        `)}
        ${section("set-goals", "Goals", "target", `
          ${row("Daily focus goal", "", number("dailyGoal", s.dailyGoal, 10, 960, "min"))}
          ${row("Weekly focus goal", "", number("weeklyGoal", s.weeklyGoal, 30, 6000, "min"))}
        `)}
        ${aiSection()}
        ${section("set-mode", "Study / work", "graduation", `
          ${row("Use Focus Studio for", "Changes which features and labels you see", `<div class="segmented small">${[["student", "Studying"], ["professional", "Work"], ["both", "Both"]].map(([k, l]) => `<button class="${s.mode === k ? "active" : ""}" data-action="mode" data-v="${k}">${l}</button>`).join("")}</div>`)}
          ${row("Default qualification", "Used when adding subjects", `<select data-set="qualification">${Object.keys(QUALIFICATIONS).map((q) => `<option ${q === s.qualification ? "selected" : ""}>${esc(q)}</option>`).join("")}</select>`)}
        `)}
        ${section("set-data", "Your data", "download", `
          <p class="muted small">Everything is stored privately in this browser — nothing is uploaded. Export a backup to move to another device.</p>
          <div class="btn-row">
            <button class="btn btn-ghost" data-action="export-json">${icon("download", 15)} Backup (JSON)</button>
            <label class="btn btn-ghost file-btn">${icon("upload", 15)} Restore backup<input type="file" accept="application/json,.json" id="import-file" hidden></label>
            <button class="btn btn-ghost" data-action="export-csv">${icon("download", 15)} Sessions (CSV)</button>
            <button class="btn btn-ghost" data-action="export-ics">${icon("calendar", 15)} Calendar (.ics)</button>
          </div>
          <div class="btn-row">
            <button class="btn btn-ghost" data-action="sample">${icon("sparkle", 15)} Load sample data</button>
            <button class="btn btn-danger-ghost" data-action="reset">${icon("trash", 15)} Delete all data</button>
          </div>
        `)}
        <section class="card set-section about">
          <h2>${icon("zap", 17)}Keyboard shortcuts</h2>
          <div class="shortcuts">
            <span><kbd>Space</kbd> Start / pause timer</span><span><kbd>R</kbd> Reset</span><span><kbd>S</kbd> Skip</span>
            <span><kbd>D</kbd> Log distraction</span><span><kbd>F</kbd> Full-screen focus</span><span><kbd>N</kbd> New task (Tasks page)</span>
            <span><kbd>1</kbd>–<kbd>7</kbd> Switch pages</span><span><kbd>M</kbd> Music panel</span>
          </div>
        </section>
      </div>`;
  },

  onClick(action, target) {
    const v = target.dataset.v;
    switch (action) {
      case "jump": document.getElementById(target.dataset.id)?.scrollIntoView({ behavior: "smooth", block: "start" }); return true;
      case "theme": update((s) => (s.settings.theme = v)); return true;
      case "accent": update((s) => (s.settings.accent = v)); return true;
      case "mode": update((s) => (s.settings.mode = v)); return true;
      case "lock-penalty": update((s) => (s.settings.lockPenalty = v)); return true;
      case "ai-remove-key": setAiKey("", false); toast("API key removed from this browser"); this.rerender(); return true;
      case "ai-test": testAi(target); return true;
      case "preset": {
        const p = PRESETS[v];
        update((s) => Object.assign(s.settings, { preset: v, focus: p.focus, short: p.short, long: p.long }));
        timer.syncDurations();
        return true;
      }
      case "preview": playAlarm(getState().settings.sound, getState().settings.volume); return true;
      case "remove-sound":
        setCustomSound(null);
        update((s) => { if (s.settings.sound === "custom") s.settings.sound = "bell"; });
        toast("Custom sound removed");
        return true;
      case "export-json": download(`focus-studio-backup-${todayKey()}.json`, exportJSON(), "application/json"); toast("Backup downloaded", { type: "success" }); return true;
      case "export-csv": exportCsv(); return true;
      case "export-ics": exportIcs(); return true;
      case "sample":
        confirmBox("This replaces your current tasks, subjects and history with sample data. Export a backup first if you want to keep them.", { title: "Load sample data?", confirmText: "Load sample data" })
          .then((ok) => ok && loadSampleData());
        return true;
      case "reset":
        confirmBox("This permanently deletes all your tasks, subjects, events, sessions and settings on this device.", { title: "Delete everything?", confirmText: "Delete all data" })
          .then((ok) => { if (ok) { resetAll(); toast("All data deleted"); } });
        return true;
      default: return false;
    }
  },

  async onChange(target) {
    if (target.dataset.ai) return changeAi(target, this);
    if (target.id === "sound-file") return uploadSound(target);
    if (target.id === "import-file") return importFile(target);
    const key = target.dataset.set;
    if (!key) return;
    if (key === "notifications" && target.checked) {
      const ok = await requestNotifications();
      if (!ok) { target.checked = false; return; }
    }
    let value = target.type === "checkbox" ? target.checked : target.type === "number" || target.type === "range" ? Number(target.value) : target.value;
    if (target.type === "number") {
      const min = Number(target.min), max = Number(target.max);
      if (!isFinite(value) || target.value === "") { target.value = getState().settings[key]; return; }
      value = clamp(Math.round(value), min, max);
      target.value = value;
    }
    const timerKeys = ["focus", "short", "long"];
    update((s) => {
      s.settings[key] = value;
      if (timerKeys.includes(key)) {
        const match = Object.entries(PRESETS).find(([, p]) => p.focus === s.settings.focus && p.short === s.settings.short && p.long === s.settings.long);
        s.settings.preset = match ? match[0] : "custom";
      }
    }, { silent: target.type === "range" });
    if (timerKeys.includes(key)) timer.syncDurations();
  },
};

function uploadSound(input) {
  const file = input.files[0];
  if (!file) return;
  if (file.size > 1.5 * 1024 * 1024) { toast("That file is too big — please use one under 1.5 MB.", { type: "error" }); return; }
  const reader = new FileReader();
  reader.onload = () => {
    if (setCustomSound(reader.result)) {
      update((s) => (s.settings.sound = "custom"));
      toast("Custom sound saved", { type: "success" });
      playAlarm("custom", getState().settings.volume);
    } else toast("Not enough storage space for that sound.", { type: "error" });
  };
  reader.onerror = () => toast("Couldn't read that file.", { type: "error" });
  reader.readAsDataURL(file);
}

function importFile(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    const ok = await confirmBox("Restoring replaces all current data on this device with the backup.", { title: "Restore backup?", confirmText: "Restore" });
    if (!ok) return;
    try {
      importJSON(reader.result);
      toast("Backup restored", { type: "success" });
    } catch (err) {
      toast(err instanceof SyntaxError ? "That file isn't valid JSON." : err.message, { type: "error", duration: 6000 });
    }
  };
  reader.readAsText(file);
  input.value = "";
}

/* ---------- AI planner (built-in relay or bring your own key) ---------- */
function aiSection() {
  const a = getState().settings.ai;
  const provider = a.provider in PROVIDERS ? a.provider : "builtin";
  const p = PROVIDERS[provider];
  const key = getAiKey();
  const custom = provider === "custom";
  const builtin = provider === "builtin";
  const providerRow = row("Provider", builtin ? "Free for everyone, with fair-use limits. Pick a provider below to use your own key instead." : custom ? "Any OpenAI-compatible API: OpenRouter, Groq, a local Ollama, or your own proxy" : p.keyUrl ? `Get a key: <a class="link" href="${p.keyUrl}" target="_blank" rel="noopener">${esc(new URL(p.keyUrl).host)}</a>` : "", `<select data-ai="provider" class="wide-input">${selectOptions(Object.fromEntries(Object.entries(PROVIDERS).map(([k, v]) => [k, v.label])), provider)}</select>`);
  if (builtin) return section("set-ai", "AI planner", "sparkle", `
    <p class="muted small">The planner's AI assistant works out of the box through <strong>Focus Studio's relay</strong>: a small server that holds the shared key, so no key ever reaches your browser. It only accepts planning requests, sends your subjects, tasks, exams and free slots to Google Gemini, and keeps nothing itself. If it's busy or over its daily limit, the planner falls back to the offline planner.</p>
    ${providerRow}
    ${row("Check it works", "Pings the relay", `<button class="btn btn-ghost btn-sm" data-action="ai-test">${icon("zap", 13)} Test connection</button>`)}
  `);
  return section("set-ai", "AI planner", "sparkle", `
    <p class="muted small">Bring your own key: your key is stored only in this browser, is never included in backups, and is sent only to the provider you pick. You pay that provider for usage (planning a month costs a fraction of a cent on small models). Switch the provider back to Built-in AI to use the shared relay.</p>
    ${providerRow}
    ${custom ? row("Base URL", "Must end before /chat/completions and allow requests from this site (CORS)", `<input type="url" data-ai="baseUrl" value="${esc(a.baseUrl)}" placeholder="https://openrouter.ai/api/v1" class="wide-input">`) : ""}
    ${row("Model", p.model ? `Default: ${p.model}` : "Required for a custom URL", `<input data-ai="model" value="${esc(a.model)}" placeholder="${esc(p.model || "model name")}" class="wide-input" autocomplete="off" spellcheck="false">`)}
    ${row("API key", key ? `Saved ${a.remember ? "on this device" : "for this tab only"} · ends in …${esc(key.slice(-4))}` : custom ? "Optional for a custom URL" : "Not set", `<div class="inline"><input type="password" data-ai="key" placeholder="${key ? "Replace key…" : "Paste your key"}" class="wide-input" autocomplete="off" spellcheck="false" aria-label="API key">${key ? `<button class="btn btn-ghost btn-sm" data-action="ai-remove-key">Remove</button>` : ""}</div>`)}
    ${row("Remember key", "Off = forgotten when you close this tab (safer on shared computers)", `<input type="checkbox" class="switch" data-ai="remember" ${a.remember ? "checked" : ""} aria-label="Remember key">`)}
    ${row("Check it works", "Sends a tiny test request", `<button class="btn btn-ghost btn-sm" data-action="ai-test">${icon("zap", 13)} Test connection</button>`)}
  `);
}

function changeAi(target, view) {
  const field = target.dataset.ai;
  if (field === "key") {
    const key = target.value.trim();
    if (!key) return;
    setAiKey(key, getState().settings.ai.remember);
    target.value = "";
    toast("API key saved in this browser", { type: "success" });
    view.rerender();
    return;
  }
  const value = field === "remember" ? target.checked : target.value.trim();
  update((s) => (s.settings.ai[field] = value));
  if (field === "remember" && getAiKey()) setAiKey(getAiKey(), value);
  if (field === "provider") update((s) => (s.settings.ai.model = ""));
}

async function testAi(btn) {
  btn.disabled = true;
  const label = btn.innerHTML;
  btn.innerHTML = `<span class="spinner"></span> Testing…`;
  try {
    await testConnection();
    toast("Connected — the AI planner is ready.", { type: "success" });
  } catch (err) {
    toast(err.message || "Test failed.", { type: "error", duration: 8000 });
  } finally {
    btn.disabled = false;
    btn.innerHTML = label;
  }
}
