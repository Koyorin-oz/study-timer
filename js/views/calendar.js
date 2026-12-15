// views/calendar.js — month calendar with exams, meetings, deadlines, revision,
// task due dates and study time per day. Exports to .ics for Google/Apple/Outlook.

import { getState } from "../storage.js";
import { icon } from "../icons.js";
import { EVENT_TYPES } from "../data.js";
import { emptyState, toast } from "../ui.js";
import { pageHeader, card, eventRow, taskRow } from "../components.js";
import { minutesByDay, sessionsBetween, subjectInfo } from "../analytics.js";
import { esc, dateKey, todayKey, parseKey, addDays, startOfWeek, fmtMinutes, fmtTime, download } from "../utils.js";

let month = new Date(); // which month is showing
let selected = todayKey();

function dayItems(key) {
  const st = getState();
  return {
    events: st.events.filter((e) => e.date === key).sort((a, b) => (a.time || "").localeCompare(b.time || "")),
    tasks: st.tasks.filter((t) => t.due === key),
    projects: st.subjects.filter((s) => s.type === "project" && s.deadline === key && !s.archived),
    planned: st.plan.filter((p) => p.date === key && (p.status === "accepted" || p.status === "done")).sort((a, b) => a.start.localeCompare(b.start)),
  };
}

function gridHtml() {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = startOfWeek(first);
  const byDay = minutesByDay();
  const today = todayKey();
  const maxMins = Math.max(60, ...Object.values(byDay));
  const weekdays = Array.from({ length: 7 }, (_, i) => addDays(start, i).toLocaleDateString(undefined, { weekday: "short" }));
  let cells = "";
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i);
    const key = dateKey(d);
    const inMonth = d.getMonth() === month.getMonth();
    const { events, tasks, projects, planned } = dayItems(key);
    const openTasks = tasks.filter((t) => !t.done).length;
    const mins = byDay[key] || 0;
    const pills = [
      ...events.map((e) => `<span class="cal-pill" style="--c:${(EVENT_TYPES[e.type] || EVENT_TYPES.other).color}">${esc(e.title)}</span>`),
      ...projects.map((p) => `<span class="cal-pill" style="--c:${p.color}">${esc(p.name)}</span>`),
      ...planned.map((p) => `<span class="cal-pill plan-pill ${p.status === "done" ? "done" : ""}" style="--c:${subjectInfo(p.subjectId).color}">${esc(p.start)} ${esc(p.title)}</span>`),
    ];
    cells += `<button class="cal-day ${inMonth ? "" : "out"} ${key === today ? "today" : ""} ${key === selected ? "selected" : ""}" data-action="select-day" data-key="${key}" aria-label="${esc(d.toDateString())}">
      <span class="cal-num">${d.getDate()}</span>
      <span class="cal-pills">${pills.slice(0, 2).join("")}${pills.length > 2 ? `<span class="cal-more">+${pills.length - 2}</span>` : ""}</span>
      <span class="cal-foot">
        ${openTasks ? `<span class="cal-tasks" title="${openTasks} task(s) due">${openTasks}</span>` : "<span></span>"}
        ${mins ? `<span class="cal-mins" style="--w:${Math.max(18, (mins / maxMins) * 100)}%" title="${fmtMinutes(mins)} studied"></span>` : ""}
      </span>
    </button>`;
  }
  return `<div class="cal-weekdays">${weekdays.map((w) => `<span>${w}</span>`).join("")}</div><div class="cal-grid">${cells}</div>`;
}

function dayPanel() {
  const { events, tasks, projects, planned } = dayItems(selected);
  const sessions = sessionsBetween(selected, selected);
  const mins = sessions.reduce((a, s) => a + s.minutes, 0);
  const title = parseKey(selected).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const nothing = !events.length && !tasks.length && !projects.length && !sessions.length && !planned.length;
  const now = new Date();
  const ended = (p) => { const d = parseKey(p.date); d.setHours(0, Number(p.start.slice(0, 2)) * 60 + Number(p.start.slice(3)) + p.minutes); return d < now; };
  return card(title, `
    ${nothing ? emptyState("calendar", "Nothing on this day", "Add an exam, meeting, deadline or revision session.") : ""}
    ${events.length || projects.length ? `<h4 class="mini-head">Events</h4><ul class="event-list">${events.map((e) => eventRow(e, { showDate: false })).join("")}${projects.map((p) => eventRow({ id: "", title: `${p.name} deadline`, type: "deadline", date: p.deadline, subjectId: "" }, { showDate: false })).join("")}</ul>` : ""}
    ${planned.length ? `<h4 class="mini-head">Planned study <a href="#planner" class="link">Planner</a></h4><ul class="session-mini">${planned.map((p) => `<li><span class="dot" style="background:${subjectInfo(p.subjectId).color}"></span>${esc(p.title)}<span class="muted">${esc(p.start)} · ${fmtMinutes(p.minutes)}${p.status === "done" ? " · done" : ""}</span>${p.status === "accepted" && !ended(p) ? `<button class="icon-btn" data-action="start-plan" data-id="${p.id}" title="Start this session">${icon("play", 13)}</button>` : ""}</li>`).join("")}</ul>` : ""}
    ${tasks.length ? `<h4 class="mini-head">Due</h4><ul class="task-list compact">${tasks.map((t) => taskRow(t, { compact: true })).join("")}</ul>` : ""}
    ${sessions.length ? `<h4 class="mini-head">Studied · ${fmtMinutes(mins)}</h4><ul class="session-mini">${sessions.map((s) => `<li><span class="dot" style="background:${subjectInfo(s.subjectId).color}"></span>${esc(subjectInfo(s.subjectId).name)}<span class="muted">${fmtTime(s.start)} · ${fmtMinutes(s.minutes)}</span></li>`).join("")}</ul>` : ""}
  `, { iconName: "calendar", action: `<button class="btn btn-primary btn-sm" data-action="add-event" data-date="${selected}">${icon("plus", 13)} Event</button>`, cls: "day-panel" });
}

/* ---------- .ics export (calendar integration) ---------- */
function icsEscape(s = "") { return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n"); }
function exportIcs() {
  const { events, plan } = getState();
  const planned = plan.filter((p) => p.status === "accepted" || p.status === "done");
  if (!events.length && !planned.length) { toast("No events to export yet.", { type: "error" }); return; }
  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Focus Studio//EN", "CALSCALE:GREGORIAN"];
  for (const e of events) {
    const date = e.date.replace(/-/g, "");
    lines.push("BEGIN:VEVENT", `UID:${e.id}@focus-studio`, `DTSTAMP:${stamp}`);
    if (e.time) {
      const t = e.time.replace(":", "") + "00";
      const end = new Date(parseKey(e.date).getTime());
      const [h, m] = e.time.split(":").map(Number);
      end.setHours(h + 1, m);
      lines.push(`DTSTART:${date}T${t}`, `DTEND:${dateKey(end).replace(/-/g, "")}T${String(end.getHours()).padStart(2, "0")}${String(end.getMinutes()).padStart(2, "0")}00`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${date}`, `DTEND;VALUE=DATE:${dateKey(addDays(parseKey(e.date), 1)).replace(/-/g, "")}`);
    }
    lines.push(`SUMMARY:${icsEscape(e.title)}`, `CATEGORIES:${icsEscape((EVENT_TYPES[e.type] || EVENT_TYPES.other).label)}`);
    if (e.notes) lines.push(`DESCRIPTION:${icsEscape(e.notes)}`);
    if (e.remind !== "" && e.remind != null) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEscape(e.title)}`, `TRIGGER:-PT${Number(e.remind)}M`, "END:VALARM");
    lines.push("END:VEVENT");
  }
  const local = (d) => `${dateKey(d).replace(/-/g, "")}T${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}00`;
  for (const p of planned) {
    const start = parseKey(p.date);
    const [h, m] = p.start.split(":").map(Number);
    start.setHours(h, m);
    const end = new Date(start.getTime() + p.minutes * 60000);
    lines.push("BEGIN:VEVENT", `UID:${p.id}@focus-studio-plan`, `DTSTAMP:${stamp}`, `DTSTART:${local(start)}`, `DTEND:${local(end)}`,
      `SUMMARY:${icsEscape(`Study: ${p.title}`)}`, "CATEGORIES:Study session");
    if (p.reason) lines.push(`DESCRIPTION:${icsEscape(p.reason)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  download("focus-studio-calendar.ics", lines.join("\r\n"), "text/calendar");
  toast("Calendar exported. Open the file to add it to Google, Apple or Outlook Calendar.", { type: "success", duration: 6000 });
}

export default {
  id: "calendar",
  title: "Calendar",
  render(el) {
    const label = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    el.innerHTML = `
      ${pageHeader("Calendar", "Exams, meetings, deadlines and study time in one place.",
        `<button class="btn btn-ghost" data-action="export-ics" title="Export to Google / Apple / Outlook">${icon("download", 16)}<span class="hide-sm">Export .ics</span></button>
         <button class="btn btn-primary" data-action="add-event" data-date="${selected}">${icon("plus", 16)}<span class="hide-sm">New event</span></button>`)}
      <div class="cal-layout">
        <section class="card cal-card">
          <header class="cal-head">
            <h2>${esc(label)}</h2>
            <div class="cal-nav">
              <button class="icon-btn" data-action="month" data-v="-1" aria-label="Previous month">${icon("chevronLeft")}</button>
              <button class="btn btn-ghost btn-sm" data-action="month" data-v="0">Today</button>
              <button class="icon-btn" data-action="month" data-v="1" aria-label="Next month">${icon("chevronRight")}</button>
            </div>
          </header>
          ${gridHtml()}
          <div class="cal-legend">${Object.values(EVENT_TYPES).map((t) => `<span><span class="dot" style="background:${t.color}"></span>${t.label}</span>`).join("")}<span><span class="cal-tasks">1</span> tasks due</span><span><span class="cal-mins cal-mins-key"></span> study time</span></div>
        </section>
        ${dayPanel()}
      </div>`;
  },
  onClick(action, target) {
    if (action === "month") {
      const v = Number(target.dataset.v);
      month = v === 0 ? new Date() : new Date(month.getFullYear(), month.getMonth() + v, 1);
      if (v === 0) selected = todayKey();
      this.rerender();
      return true;
    }
    if (action === "select-day") {
      selected = target.dataset.key;
      const d = parseKey(selected);
      if (d.getMonth() !== month.getMonth()) month = new Date(d.getFullYear(), d.getMonth(), 1);
      this.rerender();
      return true;
    }
    if (action === "export-ics") { exportIcs(); return true; }
    return false;
  },
};

export { exportIcs };
