// actions.js — forms and actions shared by several screens
// (add/edit task, subject, project, event, revision planner, onboarding, sample data).

import { getState, update, replaceState, defaultSettings } from "./storage.js";
import { openModal, toast, confirmBox, selectOptions, subjectSelect } from "./ui.js";
import { QUALIFICATIONS, SUBJECT_COLORS, TASK_TYPES, PRIORITIES, EVENT_TYPES, REMINDERS } from "./data.js";
import { esc, uid, todayKey, dateKey, addDays, daysUntil } from "./utils.js";
import * as timer from "./timer.js";

const nextColor = () => SUBJECT_COLORS[getState().subjects.length % SUBJECT_COLORS.length];

function colorPicker(selected) {
  return `<div class="swatches">${SUBJECT_COLORS.map((c) => `
    <label class="swatch" style="--c:${c}"><input type="radio" name="color" value="${c}" ${c === selected ? "checked" : ""}><span></span></label>`).join("")}</div>`;
}

/* ================= Tasks ================= */
export function taskModal(task = null, defaults = {}) {
  const t = task || { title: "", description: "", subjectId: defaults.subjectId || "", type: defaults.type || (getState().settings.mode === "professional" ? "work" : "task"), priority: "none", due: defaults.due || "", estimate: 1, plannedFor: "" };
  openModal({
    title: task ? "Edit task" : "New task",
    submitText: task ? "Save changes" : "Add task",
    body: `
      <label class="field"><span>Task</span><input name="title" required maxlength="140" placeholder="e.g. Past paper 2 — Questions 1–8" value="${esc(t.title)}"></label>
      <label class="field"><span>Description <em>optional</em></span><textarea name="description" rows="2" placeholder="Notes, links, page numbers…">${esc(t.description)}</textarea></label>
      <div class="grid-2">
        <label class="field"><span>Subject / project</span>${subjectSelect("subjectId", t.subjectId)}</label>
        <label class="field"><span>Type</span><select name="type">${selectOptions(TASK_TYPES, t.type)}</select></label>
        <label class="field"><span>Priority</span><select name="priority">${selectOptions(Object.fromEntries(Object.entries(PRIORITIES).map(([k, v]) => [k, v.label])), t.priority)}</select></label>
        <label class="field"><span>Due date</span><input type="date" name="due" value="${t.due || ""}"></label>
        <label class="field"><span>Estimated sessions</span><input type="number" name="estimate" min="1" max="50" value="${t.estimate || 1}"></label>
        <label class="check check-field"><input type="checkbox" name="today" ${t.plannedFor === todayKey() ? "checked" : ""}><span>Plan for today</span></label>
      </div>`,
    onSubmit: (d) => {
      const fields = {
        title: d.title, description: d.description, subjectId: d.subjectId, type: d.type,
        priority: d.priority, due: d.due || "", estimate: Math.max(1, Number(d.estimate) || 1),
        plannedFor: d.today ? todayKey() : (t.plannedFor === todayKey() ? "" : t.plannedFor || ""),
      };
      update((s) => {
        if (task) Object.assign(s.tasks.find((x) => x.id === task.id), fields);
        else s.tasks.push({ id: uid(), ...fields, done: false, doneAt: null, createdAt: new Date().toISOString(), pomodoros: 0, focusMinutes: 0 });
      });
      toast(task ? "Task updated" : "Task added", { type: "success" });
    },
  });
}

export function toggleTask(id) {
  update((s) => {
    const t = s.tasks.find((x) => x.id === id);
    if (!t) return;
    t.done = !t.done;
    t.doneAt = t.done ? new Date().toISOString() : null;
  });
}

export async function deleteTask(id) {
  const t = getState().tasks.find((x) => x.id === id);
  if (!t) return;
  const backup = { ...t };
  update((s) => (s.tasks = s.tasks.filter((x) => x.id !== id)));
  toast(`Deleted “${t.title}”`, { action: "Undo", onAction: () => update((s) => s.tasks.push(backup)) });
}

export function togglePlanToday(id) {
  update((s) => {
    const t = s.tasks.find((x) => x.id === id);
    if (t) t.plannedFor = t.plannedFor === todayKey() ? "" : todayKey();
  });
}

/** Link the timer to a task and jump to the timer page */
export function focusOn({ taskId = "", subjectId = "", planId = "" } = {}) {
  const task = getState().tasks.find((t) => t.id === taskId);
  timer.linkTo({ taskId, subjectId: task ? task.subjectId : subjectId, planId });
  if (timer.T().mode !== "pomodoro") timer.setMode("pomodoro");
  if (timer.T().phase !== "focus" && timer.T().status !== "running") timer.setPhase("focus");
  location.hash = "#timer";
}

/** Start a planned session: link the timer to it and open the timer */
export function startPlanned(id) {
  const p = getState().plan.find((x) => x.id === id);
  if (!p) return;
  if (timer.inFocusSession() && timer.T().planId !== id) {
    toast("Finish or end the current focus session first.", { type: "error" });
    location.hash = "#timer";
    return;
  }
  focusOn({ taskId: p.taskId, subjectId: p.subjectId, planId: p.id });
  if (p.title && !timer.T().note) timer.setNote(p.title);
}

/* ================= Subjects & projects ================= */
export function subjectModal(subject = null) {
  const s = subject || { qualification: getState().settings.qualification, name: "", color: nextColor() };
  const quals = Object.keys(QUALIFICATIONS);
  const listFor = (q) => (QUALIFICATIONS[q] || []).map((n) => `<option value="${esc(n)}" ${n === s.name ? "selected" : ""}>${esc(n)}</option>`).join("");
  openModal({
    title: subject ? "Edit subject" : "Add subject",
    submitText: subject ? "Save" : "Add subject",
    body: `
      <label class="field"><span>Qualification</span>
        <select name="qualification" id="qual-select">${quals.map((q) => `<option ${q === s.qualification ? "selected" : ""}>${esc(q)}</option>`).join("")}<option value="Other" ${s.qualification === "Other" ? "selected" : ""}>Other / custom</option></select></label>
      <label class="field" id="subj-pick"><span>Subject</span><select name="pick" id="subj-select">${listFor(s.qualification)}</select></label>
      <label class="field"><span>Or type a custom name <em>optional</em></span><input name="custom" maxlength="60" placeholder="e.g. Further Maths (Edexcel)" value="${subject && !(QUALIFICATIONS[s.qualification] || []).includes(s.name) ? esc(s.name) : ""}"></label>
      <div class="field"><span>Colour</span>${colorPicker(s.color)}</div>`,
    onOpen: (form) => {
      form.querySelector("#qual-select").addEventListener("change", (e) => {
        form.querySelector("#subj-select").innerHTML = listFor(e.target.value);
        form.querySelector("#subj-pick").hidden = !QUALIFICATIONS[e.target.value];
      });
      form.querySelector("#subj-pick").hidden = !QUALIFICATIONS[s.qualification];
    },
    onSubmit: (d) => {
      const name = d.custom || (QUALIFICATIONS[d.qualification] ? d.pick : "");
      if (!name) { toast("Choose a subject or type a name.", { type: "error" }); return false; }
      const qualification = d.qualification === "Other" ? "" : d.qualification;
      const dup = getState().subjects.find((x) => x.id !== subject?.id && x.type === "subject" && x.name === name && x.qualification === qualification);
      if (dup) { toast("You've already added that subject.", { type: "error" }); return false; }
      update((st) => {
        if (subject) Object.assign(st.subjects.find((x) => x.id === subject.id), { name, qualification, color: d.color || s.color });
        else st.subjects.push({ id: uid(), type: "subject", name, qualification, color: d.color || s.color, archived: false, createdAt: new Date().toISOString() });
      });
      toast(subject ? "Subject updated" : `${name} added`, { type: "success" });
    },
  });
}

export function projectModal(project = null) {
  const p = project || { name: "", description: "", deadline: "", color: nextColor() };
  openModal({
    title: project ? "Edit project" : "New project",
    submitText: project ? "Save" : "Create project",
    body: `
      <label class="field"><span>Project name</span><input name="name" required maxlength="60" placeholder="e.g. Portfolio website" value="${esc(p.name)}"></label>
      <label class="field"><span>Description <em>optional</em></span><textarea name="description" rows="2">${esc(p.description || "")}</textarea></label>
      <label class="field"><span>Deadline <em>optional</em></span><input type="date" name="deadline" value="${p.deadline || ""}"></label>
      <div class="field"><span>Colour</span>${colorPicker(p.color)}</div>`,
    onSubmit: (d) => {
      update((st) => {
        const fields = { name: d.name, description: d.description, deadline: d.deadline || "", color: d.color || p.color };
        if (project) Object.assign(st.subjects.find((x) => x.id === project.id), fields);
        else st.subjects.push({ id: uid(), type: "project", ...fields, archived: false, createdAt: new Date().toISOString() });
      });
      toast(project ? "Project updated" : "Project created", { type: "success" });
    },
  });
}

export async function deleteSubject(id) {
  const s = getState().subjects.find((x) => x.id === id);
  if (!s) return;
  const ok = await confirmBox(`Delete “${s.name}”? Its tasks and history are kept but will show as having no ${s.type}.`, { title: `Delete ${s.type}?` });
  if (!ok) return;
  update((st) => {
    st.subjects = st.subjects.filter((x) => x.id !== id);
    st.tasks.forEach((t) => { if (t.subjectId === id) t.subjectId = ""; });
    st.events.forEach((e) => { if (e.subjectId === id) e.subjectId = ""; });
  });
  toast(`${s.name} deleted`);
}

/* ================= Calendar events ================= */
export function eventModal(ev = null, defaults = {}) {
  const e = ev || { title: "", type: defaults.type || "exam", date: defaults.date || todayKey(), time: "", subjectId: "", remind: "", notes: "" };
  openModal({
    title: ev ? "Edit event" : "New event",
    submitText: ev ? "Save" : "Add event",
    body: `
      <label class="field"><span>Title</span><input name="title" required maxlength="100" placeholder="e.g. Physics Paper 1" value="${esc(e.title)}"></label>
      <div class="grid-2">
        <label class="field"><span>Type</span><select name="type">${selectOptions(Object.fromEntries(Object.entries(EVENT_TYPES).map(([k, v]) => [k, v.label])), e.type)}</select></label>
        <label class="field"><span>Subject / project</span>${subjectSelect("subjectId", e.subjectId, { none: "None" })}</label>
        <label class="field"><span>Date</span><input type="date" name="date" required value="${e.date}"></label>
        <label class="field"><span>Time <em>optional</em></span><input type="time" name="time" value="${e.time || ""}"></label>
      </div>
      <label class="field"><span>Reminder</span><select name="remind">${selectOptions(REMINDERS, e.remind)}</select></label>
      <label class="field"><span>Notes <em>optional</em></span><textarea name="notes" rows="2" placeholder="Room, topics, what to bring…">${esc(e.notes || "")}</textarea></label>`,
    onSubmit: (d) => {
      const fields = { title: d.title, type: d.type, subjectId: d.subjectId, date: d.date, time: d.time, remind: d.remind, notes: d.notes };
      let newId = null;
      update((st) => {
        if (ev) {
          Object.assign(st.events.find((x) => x.id === ev.id), fields);
          st.notified = st.notified.filter((n) => n !== ev.id); // re-arm reminder after edits
        } else {
          newId = uid();
          st.events.push({ id: newId, ...fields });
        }
      });
      if (!ev && d.type === "exam" && daysUntil(d.date) > 1) {
        toast("Exam added", { type: "success", action: "Plan revision", onAction: () => revisionPlanner(newId), duration: 7000 });
      } else toast(ev ? "Event updated" : "Event added", { type: "success" });
    },
  });
}

export async function deleteEvent(id) {
  const e = getState().events.find((x) => x.id === id);
  if (!e) return;
  const backup = { ...e };
  update((st) => (st.events = st.events.filter((x) => x.id !== id)));
  toast(`Deleted “${e.title}”`, { action: "Undo", onAction: () => update((st) => st.events.push(backup)) });
}

/** Spread revision tasks evenly between tomorrow and the day before an exam */
export function revisionPlanner(examId) {
  const exam = getState().events.find((e) => e.id === examId);
  if (!exam) return;
  const days = daysUntil(exam.date);
  if (days < 2) { toast("This exam is too soon to plan sessions for.", { type: "error" }); return; }
  openModal({
    title: `Plan revision for ${exam.title}`,
    submitText: "Create plan",
    body: `
      <p class="muted">Creates revision tasks spread evenly over the ${days - 1} day${days - 1 > 1 ? "s" : ""} before the exam. You'll see them in Tasks and on the calendar.</p>
      <div class="grid-2">
        <label class="field"><span>Number of sessions</span><input type="number" name="count" min="1" max="${Math.min(60, days - 1)}" value="${Math.min(days - 1, 8)}"></label>
        <label class="field"><span>Subject</span>${subjectSelect("subjectId", exam.subjectId, { none: "None" })}</label>
      </div>
      <label class="field"><span>Topics <em>optional, one per line — used as task names</em></span><textarea name="topics" rows="4" placeholder="Forces and motion&#10;Electricity&#10;Waves&#10;Past paper"></textarea></label>`,
    onSubmit: (d) => {
      const count = Math.max(1, Math.min(Number(d.count) || 1, days - 1));
      const topics = (d.topics || "").split("\n").map((x) => x.trim()).filter(Boolean);
      const span = days - 1; // tomorrow .. day before exam
      update((st) => {
        for (let i = 0; i < count; i++) {
          const offset = 1 + Math.floor((i * span) / count);
          const topic = topics.length ? topics[i % topics.length] : `Session ${i + 1} of ${count}`;
          st.tasks.push({
            id: uid(), title: `Revise: ${topic}`, description: `Revision for ${exam.title}`,
            subjectId: d.subjectId, type: "revision", priority: i >= count - 2 ? "high" : "medium",
            due: dateKey(addDays(new Date(), offset)), estimate: 2, plannedFor: "",
            done: false, doneAt: null, createdAt: new Date().toISOString(), pomodoros: 0, focusMinutes: 0,
          });
        }
      });
      toast(`Created ${count} revision sessions`, { type: "success" });
    },
  });
}

/* ================= First-run onboarding ================= */
export function onboarding() {
  const quals = Object.keys(QUALIFICATIONS);
  const list = (q) => QUALIFICATIONS[q].map((n) => `<label class="chip-check"><input type="checkbox" name="s:${esc(n)}"><span>${esc(n)}</span></label>`).join("");
  openModal({
    title: "Welcome to Focus Studio",
    submitText: "Get started",
    cancelText: "Skip",
    wide: true,
    body: `
      <p class="muted">A focus timer, planner and stats dashboard in one tab. Set it up in 20 seconds — you can change everything later in Settings.</p>
      <div class="field"><span>I'm using this for</span>
        <div class="segmented" role="radiogroup">
          <label><input type="radio" name="mode" value="student" checked><span>${"Studying"}</span></label>
          <label><input type="radio" name="mode" value="professional"><span>Work</span></label>
          <label><input type="radio" name="mode" value="both"><span>Both</span></label>
        </div></div>
      <div id="ob-student">
        <label class="field"><span>Qualification</span><select name="qualification" id="ob-qual">${quals.map((q) => `<option>${esc(q)}</option>`).join("")}</select></label>
        <div class="field"><span>Pick your subjects</span><div class="chip-grid" id="ob-list">${list(quals[0])}</div></div>
      </div>
      <div class="ob-sample">
        <button type="button" class="btn btn-ghost btn-sm" id="ob-sample">Or explore with sample data</button>
      </div>`,
    onOpen: (form, close) => {
      form.querySelector("#ob-qual").addEventListener("change", (e) => (form.querySelector("#ob-list").innerHTML = list(e.target.value)));
      form.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener("change", () => {
        form.querySelector("#ob-student").hidden = form.mode.value === "professional";
      }));
      form.querySelector("#ob-sample").onclick = () => { loadSampleData(); close(); };
    },
    onClose: () => update((s) => (s.settings.onboarded = true)),
    onSubmit: (d) => {
      const picks = Object.keys(d).filter((k) => k.startsWith("s:") && d[k]).map((k) => k.slice(2));
      update((st) => {
        st.settings.mode = d.mode;
        st.settings.qualification = d.qualification || st.settings.qualification;
        st.settings.onboarded = true;
        picks.forEach((name, i) => st.subjects.push({ id: uid(), type: "subject", name, qualification: d.qualification, color: SUBJECT_COLORS[(st.subjects.length + i) % SUBJECT_COLORS.length], archived: false, createdAt: new Date().toISOString() }));
      });
      toast(picks.length ? `Added ${picks.length} subjects. Press Start when you're ready.` : "All set. Press Start when you're ready.", { type: "success" });
    },
  });
}

/* ================= Sample data (great for screenshots) ================= */
export function loadSampleData() {
  const settings = { ...getState().settings, ...defaultSettings(), onboarded: true, mode: "both", accent: getState().settings.accent, theme: getState().settings.theme };
  const names = [["Mathematics", "IGCSE"], ["Physics", "IGCSE"], ["Chemistry", "IGCSE"], ["Computer Science", "IGCSE"], ["Economics", "IGCSE"], ["English Language", "IGCSE"], ["Spanish", "IGCSE"]];
  const subjects = names.map(([name, qualification], i) => ({ id: uid(), type: "subject", name, qualification, color: SUBJECT_COLORS[i], archived: false, createdAt: new Date().toISOString() }));
  const project = { id: uid(), type: "project", name: "Portfolio website", description: "Personal site for GitHub Pages", deadline: dateKey(addDays(new Date(), 20)), color: SUBJECT_COLORS[8], archived: false, createdAt: new Date().toISOString() };
  subjects.push(project);

  // Seeded random so the sample looks the same each time
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const sessions = [];
  for (let back = 48; back >= 0; back--) {
    const day = addDays(new Date(), -back);
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    if (rnd() < (weekend ? 0.3 : 0.12) && back > 0) continue; // some rest days
    const count = back === 0 ? 2 : Math.floor(rnd() * (weekend ? 3 : 5)) + 1;
    for (let i = 0; i < count; i++) {
      const subj = subjects[Math.floor(rnd() * subjects.length)];
      const start = new Date(day); start.setHours(15 + i, Math.floor(rnd() * 50), 0, 0);
      if (back === 0 && start > new Date()) start.setTime(Date.now() - (i + 1) * 3600000);
      const minutes = rnd() < 0.2 ? 50 : 25;
      sessions.push({ id: uid(), kind: "focus", start: start.toISOString(), end: new Date(start.getTime() + minutes * 60000).toISOString(), date: dateKey(start), minutes, completed: true, subjectId: subj.id, taskId: "", distractions: Math.floor(rnd() * 3), note: "" });
    }
  }
  const S = (n) => subjects.find((s) => s.name === n).id;
  const task = (title, subj, type, priority, dueIn, extra = {}) => ({ id: uid(), title, description: "", subjectId: subj, type, priority, due: dueIn === null ? "" : dateKey(addDays(new Date(), dueIn)), estimate: 2, plannedFor: "", done: false, doneAt: null, createdAt: new Date().toISOString(), pomodoros: 0, focusMinutes: 0, ...extra });
  const tasks = [
    task("Past paper 2 — Questions 1–10", S("Mathematics"), "revision", "high", 1, { plannedFor: todayKey(), pomodoros: 1, focusMinutes: 25 }),
    task("Electricity flashcards", S("Physics"), "revision", "medium", 3, { plannedFor: todayKey() }),
    task("Rates of reaction write-up", S("Chemistry"), "homework", "high", -1),
    task("Trace table practice", S("Computer Science"), "homework", "medium", 2),
    task("Market failure essay plan", S("Economics"), "assignment", "medium", 5),
    task("Spanish speaking practice — holidays", S("Spanish"), "revision", "low", 4, { plannedFor: todayKey() }),
    task("Directed writing practice", S("English Language"), "homework", "low", 8),
    task("Build stats page", project.id, "work", "high", 6),
    task("Write README with screenshots", project.id, "work", "medium", 12),
    task("Algebra worksheet", S("Mathematics"), "homework", "medium", -3, { done: true, doneAt: new Date().toISOString(), pomodoros: 2, focusMinutes: 50 }),
    task("Moles calculations", S("Chemistry"), "revision", "medium", -2, { done: true, doneAt: new Date().toISOString(), pomodoros: 1, focusMinutes: 25 }),
    task("Sorting algorithms notes", S("Computer Science"), "revision", "low", -1, { done: true, doneAt: new Date().toISOString(), pomodoros: 2, focusMinutes: 50 }),
  ];
  const ev = (title, type, dueIn, subj, time = "") => ({ id: uid(), title, type, date: dateKey(addDays(new Date(), dueIn)), time, subjectId: subj, remind: type === "meeting" ? "15" : "", notes: "" });
  const events = [
    ev("Physics Paper 1", "exam", 9, S("Physics"), "09:00"),
    ev("Maths Paper 1", "exam", 12, S("Mathematics"), "09:00"),
    ev("Chemistry Paper 1", "exam", 16, S("Chemistry"), "13:30"),
    ev("Economics mock", "exam", 21, S("Economics"), "09:00"),
    ev("Project check-in", "meeting", 2, project.id, "17:00"),
    ev("CS coursework hand-in", "deadline", 6, S("Computer Science")),
  ];
  replaceState({ settings, subjects, tasks, events, sessions, timer: null, notified: [] });
  toast("Sample data loaded — have a look around. Reset it anytime in Settings.", { type: "success", duration: 6000 });
}
