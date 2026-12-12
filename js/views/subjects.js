// views/subjects.js — subjects (students) and projects (professionals),
// with time tracked, task progress, next exam/deadline and a weekly revision overview.

import { getState, update } from "../storage.js";
import { icon } from "../icons.js";
import { emptyState } from "../ui.js";
import { pageHeader, card, isStudent, isPro } from "../components.js";
import { sessionsBetween, sumMinutes, weekKeys, upcomingEvents } from "../analytics.js";
import { esc, fmtMinutes, fmtDate, daysUntil, todayKey } from "../utils.js";

let tab = null; // "subject" | "project"

function stats(item) {
  const st = getState();
  const keys = weekKeys();
  const all = st.sessions.filter((s) => s.subjectId === item.id);
  const week = all.filter((s) => s.date >= keys[0] && s.date <= keys[6]);
  const tasks = st.tasks.filter((t) => t.subjectId === item.id);
  const done = tasks.filter((t) => t.done).length;
  const next = upcomingEvents(null, 365).find((e) => e.subjectId === item.id && (e.type === "exam" || e.type === "deadline"));
  return { total: sumMinutes(all), week: sumMinutes(week), tasks: tasks.length, done, next, sessions: all.length };
}

function itemCard(item) {
  const s = stats(item);
  const pct = s.tasks ? Math.round((s.done / s.tasks) * 100) : 0;
  const deadline = item.type === "project" && item.deadline ? item.deadline : null;
  const nextLine = s.next
    ? `${icon(s.next.type === "exam" ? "graduation" : "flag", 14)} ${esc(s.next.title)} · ${daysUntil(s.next.date) === 0 ? "today" : `${daysUntil(s.next.date)}d`}`
    : deadline ? `${icon("flag", 14)} Deadline ${esc(fmtDate(deadline))} · ${daysUntil(deadline) >= 0 ? `${daysUntil(deadline)}d left` : "passed"}` : "";
  return `<article class="subject-card" style="--c:${item.color}">
    <header>
      <span class="subject-dot"></span>
      <div class="subject-title"><h3>${esc(item.name)}</h3><span class="muted small">${esc(item.qualification || (item.type === "project" ? "Project" : "Subject"))}</span></div>
      <div class="subject-menu">
        <button class="icon-btn" data-action="focus-subject" data-id="${item.id}" title="Start a focus session">${icon("play", 15)}</button>
        <button class="icon-btn" data-action="edit-subject" data-id="${item.id}" title="Edit">${icon("edit", 15)}</button>
        <button class="icon-btn danger" data-action="delete-subject" data-id="${item.id}" title="Delete">${icon("trash", 15)}</button>
      </div>
    </header>
    <div class="subject-stats">
      <div><strong>${fmtMinutes(s.week)}</strong><span>this week</span></div>
      <div><strong>${fmtMinutes(s.total)}</strong><span>all time</span></div>
      <div><strong>${s.done}/${s.tasks}</strong><span>tasks</span></div>
    </div>
    <div class="progress-line"><div style="width:${pct}%;background:var(--c)"></div></div>
    <footer>
      <span class="muted small">${nextLine || "No upcoming exam or deadline"}</span>
      <button class="btn btn-ghost btn-sm" data-action="add-task" data-subject="${item.id}">${icon("plus", 13)} Task</button>
    </footer>
  </article>`;
}

function weeklyOverview(items) {
  const keys = weekKeys();
  const st = getState();
  const rows = items.map((it) => {
    const mins = sumMinutes(sessionsBetween(keys[0], keys[6]).filter((s) => s.subjectId === it.id));
    const rev = st.tasks.filter((t) => t.subjectId === it.id && t.type === "revision" && t.due >= keys[0] && t.due <= keys[6]);
    return { it, mins, revDone: rev.filter((t) => t.done).length, revTotal: rev.length };
  }).sort((a, b) => b.mins - a.mins);
  const max = Math.max(60, ...rows.map((r) => r.mins));
  return card("Weekly revision overview", `
    <div class="overview">${rows.map((r) => `
      <div class="ov-row">
        <span class="ov-name"><span class="dot" style="background:${r.it.color}"></span>${esc(r.it.name)}</span>
        <div class="ov-bar"><div style="width:${(r.mins / max) * 100}%;background:${r.it.color}"></div></div>
        <span class="ov-val">${fmtMinutes(r.mins)}</span>
        <span class="ov-rev muted small">${r.revTotal ? `${r.revDone}/${r.revTotal} revision` : "—"}</span>
      </div>`).join("")}
    </div>`, { iconName: "chart", cls: "overview-card" });
}

export default {
  id: "subjects",
  title: "Subjects",
  render(el) {
    const st = getState();
    if (!tab) tab = isStudent() ? "subject" : "project";
    if (!isPro()) tab = "subject";
    if (!isStudent()) tab = "project";
    const items = st.subjects.filter((s) => s.type === tab && !s.archived);
    const both = isStudent() && isPro();
    const label = tab === "subject" ? "Subjects" : "Projects";
    el.innerHTML = `
      ${pageHeader(both ? "Subjects & projects" : label, tab === "subject" ? "Track time, tasks and exams for each subject." : "Track time, tasks and deadlines for each project.",
        `<button class="btn btn-primary" data-action="${tab === "subject" ? "add-subject" : "add-project"}">${icon("plus", 16)}<span class="hide-sm">Add ${tab}</span></button>`)}
      ${both ? `<div class="segmented small tabs-row"><button class="${tab === "subject" ? "active" : ""}" data-action="tab" data-v="subject">${icon("graduation", 14)} Subjects</button><button class="${tab === "project" ? "active" : ""}" data-action="tab" data-v="project">${icon("briefcase", 14)} Projects</button></div>` : ""}
      ${items.length && tab === "subject" ? weeklyOverview(items) : ""}
      ${items.length
        ? `<div class="subject-grid">${items.map(itemCard).join("")}</div>`
        : emptyState(tab === "subject" ? "graduation" : "briefcase", `No ${label.toLowerCase()} yet`,
            tab === "subject" ? "Add the subjects you're studying — IGCSE, GCSE, A-Level, IB, AP, SAT or American High School." : "Create a project to track work tasks, deadlines and time spent.",
            `<button class="btn btn-primary" data-action="${tab === "subject" ? "add-subject" : "add-project"}">${icon("plus", 15)} Add ${tab}</button>`)}`;
  },
  onClick(action, target) {
    if (action === "tab") { tab = target.dataset.v; this.rerender(); return true; }
    return false;
  },
};
