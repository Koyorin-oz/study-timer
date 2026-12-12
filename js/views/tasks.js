// views/tasks.js — the task manager: quick add, filters, grouping, progress.

import { getState, update } from "../storage.js";
import { icon } from "../icons.js";
import { TASK_TYPES, PRIORITIES } from "../data.js";
import { subjectSelect, emptyState, selectOptions, toast } from "../ui.js";
import { pageHeader, taskRow } from "../components.js";
import { esc, uid, todayKey, daysUntil } from "../utils.js";

// Filters are remembered while you move around the app
const f = { q: "", status: "active", subject: "", type: "", sort: "due" };

function filtered() {
  const { tasks } = getState();
  const today = todayKey();
  const q = f.q.toLowerCase();
  return tasks.filter((t) => {
    if (f.status === "active" && t.done) return false;
    if (f.status === "done" && !t.done) return false;
    if (f.status === "today" && !(t.plannedFor === today || t.due === today || (!t.done && t.due && t.due < today))) return false;
    if (f.subject && t.subjectId !== f.subject) return false;
    if (f.type && t.type !== f.type) return false;
    if (q && !(t.title + " " + (t.description || "")).toLowerCase().includes(q)) return false;
    return true;
  });
}

function sortTasks(list) {
  const pr = (t) => PRIORITIES[t.priority || "none"].rank;
  const byDue = (a, b) => (a.due || "9999").localeCompare(b.due || "9999") || pr(a) - pr(b);
  const sorters = {
    due: byDue,
    priority: (a, b) => pr(a) - pr(b) || byDue(a, b),
    newest: (a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""),
    title: (a, b) => a.title.localeCompare(b.title),
  };
  return [...list].sort((a, b) => (f.status === "all" ? a.done - b.done : 0) || sorters[f.sort](a, b));
}

function groupOf(t) {
  if (t.done) return "Completed";
  if (!t.due) return "No due date";
  const d = daysUntil(t.due);
  if (d < 0) return "Overdue";
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d <= 7) return "Next 7 days";
  return "Later";
}

function listHtml() {
  const list = sortTasks(filtered());
  const all = getState().tasks;
  if (!all.length) {
    return emptyState("tasks", "No tasks yet", "Add your homework, revision or work tasks above. Link them to a subject to track time.");
  }
  if (!list.length) {
    return emptyState("search", f.status === "done" ? "Nothing completed yet" : "No matching tasks", f.status === "done" ? "Tick off a task and it'll show up here." : "Try a different filter or search.");
  }
  if (f.sort !== "due") return `<ul class="task-list">${list.map((t) => taskRow(t)).join("")}</ul>`;
  const order = ["Overdue", "Today", "Tomorrow", "Next 7 days", "Later", "No due date", "Completed"];
  const groups = {};
  list.forEach((t) => (groups[groupOf(t)] ||= []).push(t));
  return order.filter((g) => groups[g]).map((g) => `
    <div class="task-group">
      <h3 class="group-title ${g === "Overdue" ? "danger" : ""}">${g}<span>${groups[g].length}</span></h3>
      <ul class="task-list">${groups[g].map((t) => taskRow(t)).join("")}</ul>
    </div>`).join("");
}

function progressHtml() {
  // Progress counts tasks matching subject/type/search, ignoring the status tab
  const { tasks } = getState();
  const scope = tasks.filter((t) => (!f.subject || t.subjectId === f.subject) && (!f.type || t.type === f.type));
  const done = scope.filter((t) => t.done).length;
  const pct = scope.length ? Math.round((done / scope.length) * 100) : 0;
  return `<div class="task-progress">
    <div><strong>${done}</strong> of ${scope.length} completed${f.subject || f.type ? " in this filter" : ""}</div>
    <div class="progress-line"><div style="width:${pct}%"></div></div>
    <span class="muted">${pct}%</span>
  </div>`;
}

function refreshList() {
  const box = document.getElementById("task-results");
  if (box) box.innerHTML = listHtml();
}

export default {
  id: "tasks",
  title: "Tasks",
  render(el) {
    const { tasks, subjects } = getState();
    if (f.subject && !subjects.find((s) => s.id === f.subject)) f.subject = "";
    const open = tasks.filter((t) => !t.done).length;
    const overdue = tasks.filter((t) => !t.done && t.due && t.due < todayKey()).length;
    el.innerHTML = `
      ${pageHeader("Tasks", `${open} open${overdue ? ` · <span class="text-danger">${overdue} overdue</span>` : ""}`,
        `<button class="btn btn-primary" data-action="add-task">${icon("plus", 16)}<span class="hide-sm">New task</span></button>`)}
      <form class="quick-add card" id="quick-add" autocomplete="off">
        <span class="qa-icon">${icon("plus", 18)}</span>
        <input name="title" id="qa-title" placeholder="Add a task and press Enter…" maxlength="140" aria-label="New task">
        ${subjectSelect("qa-subject", f.subject, { none: "No subject" })}
        <input type="date" name="due" id="qa-due" aria-label="Due date">
        <button class="btn btn-primary btn-sm" type="submit">Add</button>
      </form>
      ${progressHtml()}
      <div class="toolbar">
        <div class="segmented small" role="tablist">
          ${[["active", "Active"], ["today", "Today"], ["done", "Completed"], ["all", "All"]].map(([k, l]) => `<button class="${f.status === k ? "active" : ""}" data-action="status" data-v="${k}">${l}</button>`).join("")}
        </div>
        <div class="toolbar-right">
          <label class="search">${icon("search", 15)}<input id="task-search" placeholder="Search" value="${esc(f.q)}" aria-label="Search tasks"></label>
          ${subjectSelect("filter-subject", f.subject, { none: "All subjects" })}
          <select id="filter-type" aria-label="Filter by type"><option value="">All types</option>${selectOptions(TASK_TYPES, f.type)}</select>
          <select id="filter-sort" aria-label="Sort by">${selectOptions({ due: "Sort: due date", priority: "Sort: priority", newest: "Sort: newest", title: "Sort: A–Z" }, f.sort)}</select>
        </div>
      </div>
      <div id="task-results">${listHtml()}</div>
      <p class="muted tiny center">Tip: press <kbd>N</kbd> to add a task. The ${icon("sun", 12)} icon plans a task for today; ${icon("play", 12)} starts a focus session on it.</p>`;
  },

  onClick(action, target) {
    if (action === "status") { f.status = target.dataset.v; this.rerender(); return true; }
    return false;
  },

  onChange(target) {
    if (target.id === "filter-subject") f.subject = target.value;
    else if (target.id === "filter-type") f.type = target.value;
    else if (target.id === "filter-sort") f.sort = target.value;
    else return;
    this.rerender();
  },

  onInput(target) {
    if (target.id === "task-search") { f.q = target.value; refreshList(); }
  },

  onSubmit(form, e) {
    if (form.id !== "quick-add") return;
    e.preventDefault();
    const title = form.title.value.trim();
    if (!title) { form.title.focus(); return; }
    const subjectId = form.querySelector("#qa-subject").value;
    const due = form.querySelector("#qa-due").value;
    update((s) => s.tasks.push({
      id: uid(), title, description: "", subjectId, type: s.settings.mode === "professional" ? "work" : "task",
      priority: "none", due, estimate: 1, plannedFor: f.status === "today" ? todayKey() : "",
      done: false, doneAt: null, createdAt: new Date().toISOString(), pomodoros: 0, focusMinutes: 0,
    }));
    toast("Task added", { type: "success" });
    setTimeout(() => document.getElementById("qa-title")?.focus(), 0);
  },

  onKey(e) {
    if (e.key.toLowerCase() === "n") { e.preventDefault(); document.getElementById("qa-title")?.focus(); return true; }
    return false;
  },
};
