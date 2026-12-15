// views/dashboard.js — the home screen: today's progress, plan, coach, exams, week.

import { getState, update } from "../storage.js";
import { icon } from "../icons.js";
import { quoteOfTheDay } from "../data.js";
import { ring, barChart, donutChart } from "../charts.js";
import { openModal, emptyState } from "../ui.js";
import { card, pageHeader, taskRow, eventRow, isStudent, isPro } from "../components.js";
import { streaks, minutesOn, weekKeys, minutesByDay, sessionsBetween, bySubject, topSlices, upcomingEvents, coachTips, nextBestTask, subjectInfo } from "../analytics.js";
import { chartWidth, esc, fmtMinutes, greeting, todayKey, parseKey, dateKey, addDays, fmtDate } from "../utils.js";

const CARD_NAMES = {
  coach: "Study Coach", goal: "Today's goal", streak: "Streak", quote: "Daily motivation",
  today: "Today's plan", exams: "Exam countdown", deadlines: "Upcoming deadlines",
  week: "This week", subjects: "Time by subject / project",
};

function goalCard() {
  const { settings, sessions } = getState();
  const mins = minutesOn(todayKey());
  const poms = sessions.filter((s) => s.date === todayKey() && s.kind === "focus" && s.completed).length;
  const pct = settings.dailyGoal ? mins / settings.dailyGoal : 0;
  return card("Today's focus", `
    <div class="goal">
      ${ring(pct, { size: 132, stroke: 11, label: fmtMinutes(mins), sub: `of ${fmtMinutes(settings.dailyGoal)}` })}
      <div class="goal-side">
        <div class="kpi-mini"><strong>${poms}</strong><span>sessions</span></div>
        <div class="kpi-mini"><strong>${Math.min(100, Math.round(pct * 100))}%</strong><span>of goal</span></div>
        <a class="btn btn-primary btn-block" href="#timer">${icon("play", 14)} Start focus</a>
      </div>
    </div>`, { iconName: "target" });
}

function streakCard() {
  const { current, best, doneToday } = streaks();
  const days = weekKeys();
  const byDay = minutesByDay();
  return card("Streak", `
    <div class="streak">
      <div class="streak-num ${current ? "on" : ""}">${icon("flame", 28)}<strong>${current}</strong><span>day${current === 1 ? "" : "s"}</span></div>
      <p class="muted small">${doneToday ? "Today counted. Keep it going tomorrow." : current ? "Do one session today to keep your streak." : "Start a streak with one session today."} Best: ${best}.</p>
      <div class="week-dots">${days.map((k) => `<span class="wd ${byDay[k] ? "on" : ""} ${k === todayKey() ? "today" : ""}" title="${esc(fmtDate(k, { weekday: "long" }))}">${parseKey(k).toLocaleDateString(undefined, { weekday: "narrow" })}</span>`).join("")}</div>
    </div>`, { iconName: "flame" });
}

function quoteCard() {
  return `<section class="card quote-card"><span class="quote-mark">“</span><p>${esc(quoteOfTheDay())}</p></section>`;
}

function coachCard() {
  const next = nextBestTask();
  const tips = coachTips().slice(0, 3);
  const nextHtml = next ? `
    <div class="coach-next">
      <div><span class="eyebrow">Up next</span><strong>${esc(next.title)}</strong>
      <span class="muted small">${next.subjectId ? esc(subjectInfo(next.subjectId).name) + " · " : ""}${next.due ? "due " + esc(fmtDate(next.due)) : "no due date"}</span></div>
      <button class="btn btn-primary btn-sm" data-action="focus-task" data-id="${next.id}">${icon("play", 13)} Start</button>
    </div>` : "";
  const tipHtml = tips.map((t) => `
    <li class="tip tone-${t.tone}">
      <span class="tip-icon">${icon(t.icon, 16)}</span>
      <div><strong>${esc(t.title)}</strong><p>${esc(t.text)}</p></div>
      ${t.taskId || t.subjectId ? `<button class="icon-btn" data-action="focus-task" data-id="${t.taskId || ""}" data-subject="${t.subjectId || ""}" title="Start a session">${icon("play", 14)}</button>` : ""}
    </li>`).join("");
  return card("Study Coach", `${nextHtml}<ul class="tips">${tipHtml}</ul>`, { iconName: "sparkle", cls: "coach" });
}

function todayCard() {
  const { tasks } = getState();
  const today = todayKey();
  const list = tasks
    .filter((t) => t.plannedFor === today || (t.due === today) || (t.done && t.doneAt && dateKey(new Date(t.doneAt)) === today && (t.plannedFor === today || t.due === today)))
    .sort((a, b) => a.done - b.done);
  const done = list.filter((t) => t.done).length;
  const planned = getState().plan.filter((p) => p.date === today && (p.status === "accepted" || p.status === "done")).sort((a, b) => a.start.localeCompare(b.start));
  const plannedHtml = planned.length ? `<h4 class="mini-head">Planned sessions <a href="#planner" class="link">Planner</a></h4><ul class="session-mini">${planned.map((p) => `<li><span class="dot" style="background:${subjectInfo(p.subjectId).color}"></span>${esc(p.title)}<span class="muted">${esc(p.start)}${p.status === "done" ? " · done" : ""}</span>${p.status === "accepted" ? `<button class="icon-btn" data-action="start-plan" data-id="${p.id}" title="Start this session">${icon("play", 13)}</button>` : ""}</li>`).join("")}</ul>` : "";
  const body = plannedHtml + (list.length
    ? `<div class="progress-line"><div style="width:${(done / list.length) * 100}%"></div></div>
       <p class="muted small">${done} of ${list.length} done</p>
       <ul class="task-list compact">${list.map((t) => taskRow(t, { compact: true })).join("")}</ul>`
    : planned.length ? "" : emptyState("sun", "Nothing planned yet", "Pick a few tasks for today — tap the sun icon on any task, or build a timetable in the Planner.", `<a href="#planner" class="btn btn-ghost btn-sm">Open planner</a>`));
  return card("Today's plan", body, { iconName: "sun", action: `<button class="icon-btn" data-action="add-task" data-today="1" title="Add a task for today">${icon("plus")}</button>` });
}

function examsCard() {
  const exams = upcomingEvents("exam", 120).slice(0, 4);
  const body = exams.length
    ? `<ul class="event-list">${exams.map((e) => eventRow(e)).join("")}</ul>`
    : emptyState("graduation", "No exams added", "Add your exams to get a countdown and a revision plan.", `<button class="btn btn-ghost btn-sm" data-action="add-event" data-type="exam">Add exam</button>`);
  return card("Exam countdown", body, { iconName: "graduation", action: `<button class="icon-btn" data-action="add-event" data-type="exam" title="Add exam">${icon("plus")}</button>` });
}

function deadlinesCard() {
  const { tasks, subjects } = getState();
  const today = todayKey();
  const until = dateKey(addDays(new Date(), 7));
  const due = tasks.filter((t) => !t.done && t.due && t.due <= until).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5);
  const events = upcomingEvents(null, 7).filter((e) => e.type === "deadline" || (isPro() && e.type === "meeting")).slice(0, 4);
  const projects = isPro() ? subjects.filter((s) => s.type === "project" && !s.archived && s.deadline && s.deadline >= today && s.deadline <= until) : [];
  const items = [
    ...events.map((e) => eventRow(e)),
    ...projects.map((p) => eventRow({ id: "", title: `${p.name} (project)`, type: "deadline", date: p.deadline, subjectId: "" })),
  ];
  const body = due.length || items.length
    ? `${items.length ? `<ul class="event-list">${items.join("")}</ul>` : ""}${due.length ? `<ul class="task-list compact">${due.map((t) => taskRow(t, { compact: true })).join("")}</ul>` : ""}`
    : emptyState("calendar", "All clear", "Nothing due in the next 7 days.");
  return card(isPro() && !isStudent() ? "Deadlines & meetings" : "Upcoming deadlines", body, { iconName: "flag" });
}

function weekCard() {
  const { settings } = getState();
  const keys = weekKeys();
  const byDay = minutesByDay();
  const data = keys.map((k) => ({ label: parseKey(k).toLocaleDateString(undefined, { weekday: "short" }), value: byDay[k] || 0, highlight: k === todayKey() }));
  const total = data.reduce((a, d) => a + d.value, 0);
  const pct = settings.weeklyGoal ? Math.min(1, total / settings.weeklyGoal) : 0;
  return card("This week", `
    <div class="week-head"><strong class="big">${fmtMinutes(total)}</strong><span class="muted">of ${fmtMinutes(settings.weeklyGoal)} weekly goal</span></div>
    <div class="progress-line"><div style="width:${pct * 100}%"></div></div>
    ${barChart(data, { width: chartWidth(720), height: 210, goal: settings.dailyGoal })}`, { iconName: "chart", cls: "span-2", action: `<a href="#stats" class="link">Full stats</a>` });
}

function subjectsCard() {
  const keys = weekKeys();
  const slices = topSlices(bySubject(sessionsBetween(keys[0], keys[6])));
  const body = slices.length ? donutChart(slices, { size: 150 }) : emptyState("book", "No sessions this week", "Your time per subject will appear here.");
  return card(isPro() && !isStudent() ? "Time by project" : "This week by subject", body, { iconName: "book" });
}

const RENDER = { coach: coachCard, goal: goalCard, streak: streakCard, quote: quoteCard, today: todayCard, exams: examsCard, deadlines: deadlinesCard, week: weekCard, subjects: subjectsCard };

export default {
  id: "dashboard",
  title: "Dashboard",
  render(el) {
    const { settings } = getState();
    const show = settings.dashboard;
    const order = ["goal", "streak", "quote", "coach", "today", "exams", "week", "subjects", "deadlines"];
    const cards = order
      .filter((k) => show[k])
      .filter((k) => !(k === "exams" && !isStudent()))
      .map((k) => RENDER[k]())
      .join("");
    el.innerHTML = `
      ${pageHeader(`${greeting()}`, esc(new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })),
        `<button class="btn btn-ghost" data-action="customise">${icon("layout", 16)}<span class="hide-sm">Customise</span></button>
         <button class="btn btn-primary" data-action="add-task">${icon("plus", 16)}<span class="hide-sm">New task</span></button>`)}
      <div class="dash-grid">${cards || emptyState("layout", "Your dashboard is empty", "Turn some cards back on.", `<button class="btn btn-primary btn-sm" data-action="customise">Customise</button>`)}</div>`;
  },
  onClick(action) {
    if (action === "customise") {
      const d = getState().settings.dashboard;
      openModal({
        title: "Customise dashboard",
        body: `<p class="muted">Choose which cards to show.</p><div class="toggle-list">${Object.entries(CARD_NAMES).map(([k, label]) => `
          <label class="switch-row"><span>${esc(label)}</span><input type="checkbox" class="switch" name="${k}" ${d[k] ? "checked" : ""}></label>`).join("")}</div>`,
        onSubmit: (data) => update((s) => Object.keys(CARD_NAMES).forEach((k) => (s.settings.dashboard[k] = Boolean(data[k])))),
      });
      return true;
    }
    return false;
  },
};
