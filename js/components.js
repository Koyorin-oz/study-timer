// components.js — small HTML building blocks reused across screens.

import { icon } from "./icons.js";
import { getState } from "./storage.js";
import { TASK_TYPES, PRIORITIES, EVENT_TYPES } from "./data.js";
import { subjectInfo } from "./analytics.js";
import { esc, relativeDay, daysUntil, todayKey, fmtDate, fmtMinutes } from "./utils.js";

export function pageHeader(title, subtitle = "", actions = "") {
  return `<header class="page-head">
    <div><h1>${esc(title)}</h1>${subtitle ? `<p class="muted">${subtitle}</p>` : ""}</div>
    ${actions ? `<div class="page-actions">${actions}</div>` : ""}
  </header>`;
}

export function subjectChip(id) {
  if (!id) return "";
  const s = subjectInfo(id);
  return `<span class="chip"><span class="dot" style="background:${s.color}"></span>${esc(s.name)}</span>`;
}

export function dueChip(due, done = false) {
  if (!due) return "";
  const d = daysUntil(due);
  const cls = done ? "" : d < 0 ? "chip-danger" : d <= 1 ? "chip-warn" : "";
  const text = Math.abs(d) <= 6 ? relativeDay(due) : fmtDate(due);
  return `<span class="chip ${cls}">${icon("calendar", 13)}${esc(text)}</span>`;
}

export function priorityFlag(p) {
  if (!p || p === "none") return "";
  return `<span class="prio prio-${p}" title="${PRIORITIES[p].label} priority">${icon("flag", 13)}</span>`;
}

/** One task row with checkbox + actions */
export function taskRow(t, { compact = false } = {}) {
  const planned = t.plannedFor === todayKey();
  const poms = t.pomodoros || 0;
  const progress = t.estimate ? `${poms}/${t.estimate}` : poms;
  return `<li class="task ${t.done ? "is-done" : ""}" data-id="${t.id}">
    <button class="checkbox ${t.done ? "checked" : ""}" data-action="toggle-task" data-id="${t.id}" aria-label="${t.done ? "Mark as not done" : "Mark as done"}">${icon("check", 14)}</button>
    <div class="task-main" data-action="edit-task" data-id="${t.id}">
      <div class="task-title">${priorityFlag(t.priority)}<span>${esc(t.title)}</span></div>
      <div class="task-meta">
        ${subjectChip(t.subjectId)}
        ${!compact && t.type && t.type !== "task" ? `<span class="chip chip-soft">${esc(TASK_TYPES[t.type] || t.type)}</span>` : ""}
        ${dueChip(t.due, t.done)}
        ${poms || (t.estimate > 1 && !compact) ? `<span class="chip chip-soft" title="Focus sessions done / estimated">${icon("timer", 13)}${progress}</span>` : ""}
        ${!compact && t.focusMinutes ? `<span class="chip chip-soft">${fmtMinutes(t.focusMinutes)}</span>` : ""}
        ${!compact && t.description ? `<span class="chip chip-soft" title="${esc(t.description)}">${icon("note", 13)}</span>` : ""}
      </div>
    </div>
    <div class="task-actions">
      ${t.done ? "" : `<button class="icon-btn" data-action="focus-task" data-id="${t.id}" title="Focus on this task">${icon("play", 15)}</button>`}
      ${compact || t.done ? "" : `<button class="icon-btn ${planned ? "is-on" : ""}" data-action="plan-today" data-id="${t.id}" title="${planned ? "Remove from today" : "Plan for today"}">${icon("sun", 16)}</button>`}
      ${compact ? "" : `<button class="icon-btn" data-action="edit-task" data-id="${t.id}" title="Edit">${icon("edit", 16)}</button>
      <button class="icon-btn danger" data-action="delete-task" data-id="${t.id}" title="Delete">${icon("trash", 16)}</button>`}
    </div>
  </li>`;
}

export function eventRow(e, { showDate = true } = {}) {
  const type = EVENT_TYPES[e.type] || EVENT_TYPES.other;
  const d = daysUntil(e.date);
  return `<li class="event-row" data-action="edit-event" data-id="${e.id}">
    <span class="event-bar" style="background:${type.color}"></span>
    <div class="event-main">
      <strong>${esc(e.title)}</strong>
      <span class="muted">${esc(type.label)}${e.time ? ` · ${esc(e.time)}` : ""}${showDate ? ` · ${esc(fmtDate(e.date, { weekday: "short", day: "numeric", month: "short" }))}` : ""}${e.subjectId ? ` · ${esc(subjectInfo(e.subjectId).name)}` : ""}</span>
    </div>
    ${showDate ? `<span class="countdown ${d <= 3 ? "soon" : ""}">${d === 0 ? "Today" : d === 1 ? "1 day" : `${d} days`}</span>` : ""}
  </li>`;
}

export function card(title, body, { action = "", cls = "", iconName = "" } = {}) {
  return `<section class="card ${cls}">
    ${title ? `<header class="card-head"><h2>${iconName ? icon(iconName, 16) : ""}${esc(title)}</h2>${action}</header>` : ""}
    ${body}
  </section>`;
}

export const isStudent = () => getState().settings.mode !== "professional";
export const isPro = () => getState().settings.mode !== "student";
