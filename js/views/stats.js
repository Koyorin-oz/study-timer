// views/stats.js — reports: week / month / all time, goals, consistency,
// subject & project breakdown, trends, streaks and full session history.

import { getState, update } from "../storage.js";
import { icon } from "../icons.js";
import { barChart, donutChart, heatmap, lineChart, ring } from "../charts.js";
import { emptyState, confirmBox, toast } from "../ui.js";
import { pageHeader, card } from "../components.js";
import { minutesByDay, sessionsBetween, sumMinutes, bySubject, topSlices, streaks, dayKeys, subjectInfo } from "../analytics.js";
import { chartWidth, esc, fmtMinutes, fmtTime, fmtDate, dateKey, todayKey, addDays, startOfWeek, parseKey, download } from "../utils.js";

let range = "week"; // "week" | "month" | "all"
let offset = 0; // 0 = this week/month, -1 = previous…
let historyLimit = 25;

function period() {
  const now = new Date();
  if (range === "week") {
    const start = addDays(startOfWeek(now), offset * 7);
    return { start, days: 7, label: offset === 0 ? "This week" : offset === -1 ? "Last week" : `Week of ${fmtDate(dateKey(start))}` };
  }
  if (range === "month") {
    const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const days = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
    return { start, days, label: start.toLocaleDateString(undefined, { month: "long", year: "numeric" }) };
  }
  const first = getState().sessions.map((s) => s.date).sort()[0] || todayKey();
  const start = parseKey(first);
  return { start, days: Math.round((parseKey(todayKey()) - start) / 86400000) + 1, label: "All time" };
}

function kpi(label, value, sub = "", trend = null) {
  const t = trend === null || !isFinite(trend) ? "" : `<span class="trend ${trend >= 0 ? "up" : "down"}">${trend >= 0 ? "▲" : "▼"} ${Math.abs(Math.round(trend))}%</span>`;
  return `<div class="kpi card"><span class="kpi-label">${label}</span><strong>${value}</strong><span class="kpi-sub">${sub} ${t}</span></div>`;
}

function exportCsv() {
  const { sessions } = getState();
  if (!sessions.length) { toast("No sessions to export yet.", { type: "error" }); return; }
  const tasks = Object.fromEntries(getState().tasks.map((t) => [t.id, t.title]));
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["Date", "Start", "End", "Minutes", "Type", "Completed", "Subject/Project", "Task", "Distractions", "Note"]];
  for (const s of [...sessions].sort((a, b) => a.start.localeCompare(b.start))) {
    rows.push([s.date, fmtTime(s.start), fmtTime(s.end), s.minutes, s.kind, s.completed ? "yes" : "no", subjectInfo(s.subjectId).name, tasks[s.taskId] || "", s.distractions || 0, s.note || ""]);
  }
  download("focus-sessions.csv", rows.map((r) => r.map(q).join(",")).join("\n"), "text/csv");
}

export default {
  id: "stats",
  title: "Statistics",
  render(el) {
    const st = getState();
    const p = period();
    const keys = dayKeys(p.start, p.days);
    const from = keys[0], to = keys.at(-1);
    const sessions = sessionsBetween(from, to);
    const total = sumMinutes(sessions);
    const byDay = minutesByDay();
    const pastDays = keys.filter((k) => k <= todayKey()).length || 1;
    const completed = sessions.filter((s) => s.kind === "focus" && s.completed).length;
    const distractions = sessions.reduce((a, s) => a + (s.distractions || 0), 0);
    const bestKey = keys.reduce((best, k) => ((byDay[k] || 0) > (byDay[best] || 0) ? k : best), keys[0]);
    const { current, best } = streaks();

    // Compare with the previous period of the same length
    let trend = null;
    if (range !== "all") {
      const prevStart = range === "week" ? addDays(p.start, -7) : new Date(p.start.getFullYear(), p.start.getMonth() - 1, 1);
      const prevDays = range === "week" ? 7 : new Date(prevStart.getFullYear(), prevStart.getMonth() + 1, 0).getDate();
      const prevKeys = dayKeys(prevStart, prevDays);
      const prev = sumMinutes(sessionsBetween(prevKeys[0], prevKeys.at(-1)));
      trend = prev ? ((total - prev) / prev) * 100 : null;
    }

    // Bar chart data: days for week/month, weeks for all-time
    let bars;
    if (range === "all") {
      const weeks = Math.min(26, Math.ceil(p.days / 7));
      const ws = addDays(startOfWeek(new Date()), -(weeks - 1) * 7);
      bars = Array.from({ length: weeks }, (_, i) => {
        const wk = dayKeys(addDays(ws, i * 7), 7);
        return { label: fmtDate(wk[0]), value: wk.reduce((a, k) => a + (byDay[k] || 0), 0), highlight: i === weeks - 1 };
      });
    } else {
      bars = keys.map((k) => ({
        label: range === "week" ? parseKey(k).toLocaleDateString(undefined, { weekday: "short" }) : String(parseKey(k).getDate()),
        value: byDay[k] || 0, highlight: k === todayKey(),
      }));
    }

    // Heatmap: last 20 weeks, Monday-aligned
    const hmStart = addDays(startOfWeek(new Date()), -19 * 7);
    const hm = dayKeys(hmStart, 140).map((k) => ({ key: k, value: byDay[k] || 0, label: fmtDate(k, { weekday: "short", day: "numeric", month: "short" }), future: k > todayKey() }));

    // Trend: last 12 weeks total
    const tStart = addDays(startOfWeek(new Date()), -11 * 7);
    const trendPts = Array.from({ length: 12 }, (_, i) => {
      const wk = dayKeys(addDays(tStart, i * 7), 7);
      return { label: fmtDate(wk[0]), value: wk.reduce((a, k) => a + (byDay[k] || 0), 0) };
    });

    const slices = topSlices(bySubject(sessions), 7);
    const todayMin = byDay[todayKey()] || 0;
    const weekKeysNow = dayKeys(startOfWeek(new Date()), 7);
    const weekMin = weekKeysNow.reduce((a, k) => a + (byDay[k] || 0), 0);
    const history = [...sessions].sort((a, b) => b.start.localeCompare(a.start));
    const tasks = Object.fromEntries(st.tasks.map((t) => [t.id, t.title]));

    el.innerHTML = `
      ${pageHeader("Statistics", "Your focus, goals and habits over time.",
        `<button class="btn btn-ghost" data-action="export-csv">${icon("download", 16)}<span class="hide-sm">Export CSV</span></button>`)}
      <div class="toolbar">
        <div class="segmented small">${[["week", "Week"], ["month", "Month"], ["all", "All time"]].map(([k, l]) => `<button class="${range === k ? "active" : ""}" data-action="range" data-v="${k}">${l}</button>`).join("")}</div>
        ${range !== "all" ? `<div class="period-nav">
          <button class="icon-btn" data-action="shift" data-v="-1" aria-label="Previous">${icon("chevronLeft")}</button>
          <strong>${esc(p.label)}</strong>
          <button class="icon-btn" data-action="shift" data-v="1" ${offset >= 0 ? "disabled" : ""} aria-label="Next">${icon("chevronRight")}</button>
        </div>` : `<strong>${esc(p.label)}</strong>`}
      </div>
      ${!st.sessions.length ? emptyState("chart", "No focus sessions yet", "Finish your first focus session and your stats will appear here.", `<a class="btn btn-primary" href="#timer">${icon("play", 14)} Start focusing</a>`) : `
      <div class="kpi-grid">
        ${kpi("Total focus", fmtMinutes(total), range === "all" ? `${sessions.length} sessions` : "vs previous", trend)}
        ${kpi("Pomodoros", completed, `${sessions.length} sessions logged`)}
        ${kpi("Daily average", fmtMinutes(total / pastDays), `over ${pastDays} day${pastDays > 1 ? "s" : ""}`)}
        ${kpi("Best day", fmtMinutes(byDay[bestKey] || 0), byDay[bestKey] ? esc(fmtDate(bestKey, { weekday: "short", day: "numeric", month: "short" })) : "—")}
        ${kpi("Streak", `${current} day${current === 1 ? "" : "s"}`, `best ${best}`)}
        ${kpi("Distractions", distractions, sessions.length ? `${(distractions / sessions.length).toFixed(1)} per session` : "")}
      </div>
      <div class="stats-grid">
        ${card(range === "all" ? "Focus per week" : "Focus per day", barChart(bars, { width: chartWidth(760), height: 250, goal: range === "all" ? st.settings.weeklyGoal : st.settings.dailyGoal }) + `<p class="muted tiny">Dashed line = your ${range === "all" ? "weekly" : "daily"} goal.</p>`, { iconName: "chart", cls: "span-2" })}
        ${card("Goals", `<div class="goal-rings">
            <div>${ring(todayMin / (st.settings.dailyGoal || 1), { size: 112, stroke: 10, label: fmtMinutes(todayMin), sub: "today" })}<span class="muted small">Goal ${fmtMinutes(st.settings.dailyGoal)}</span></div>
            <div>${ring(weekMin / (st.settings.weeklyGoal || 1), { size: 112, stroke: 10, label: fmtMinutes(weekMin), sub: "this week" })}<span class="muted small">Goal ${fmtMinutes(st.settings.weeklyGoal)}</span></div>
          </div><a href="#settings" class="link small">Change goals</a>`, { iconName: "target" })}
        ${card("Subject & project breakdown", slices.length ? donutChart(slices) : emptyState("book", "No data for this period", "Link sessions to a subject on the timer page."), { iconName: "book" })}
        ${card("Consistency", heatmap(hm) + `<div class="hm-legend muted tiny">Less <span class="hm-0"></span><span class="hm-1"></span><span class="hm-2"></span><span class="hm-3"></span><span class="hm-4"></span> More · last 20 weeks</div>`, { iconName: "flame", cls: "span-2" })}
        ${card("Productivity trend", lineChart(trendPts, { width: chartWidth(1100), height: 230 }) + `<p class="muted tiny">Total focus per week, last 12 weeks.</p>`, { iconName: "zap", cls: "span-3" })}
      </div>
      ${card(`Session history · ${esc(p.label)}`, history.length ? `
        <div class="table-wrap"><table class="history">
          <thead><tr><th>Date</th><th>Time</th><th>Length</th><th>Subject / project</th><th class="col-opt">Task</th><th class="col-opt">Distr.</th><th class="col-opt">Note</th><th></th></tr></thead>
          <tbody>${history.slice(0, historyLimit).map((s) => `<tr>
            <td>${esc(fmtDate(s.date, { day: "numeric", month: "short" }))}</td>
            <td class="muted">${fmtTime(s.start)}</td>
            <td><strong>${fmtMinutes(s.minutes)}</strong>${s.kind === "stopwatch" ? ` <span class="chip chip-soft">SW</span>` : s.completed ? "" : ` <span class="chip chip-soft">partial</span>`}</td>
            <td><span class="dot" style="background:${subjectInfo(s.subjectId).color}"></span> ${esc(subjectInfo(s.subjectId).name)}</td>
            <td class="col-opt muted">${esc(tasks[s.taskId] || "—")}</td>
            <td class="col-opt">${s.distractions || 0}</td>
            <td class="col-opt muted note-cell" title="${esc(s.note || "")}">${esc(s.note || "—")}</td>
            <td><button class="icon-btn danger" data-action="delete-session" data-id="${s.id}" title="Delete session">${icon("trash", 14)}</button></td>
          </tr>`).join("")}</tbody>
        </table></div>
        ${history.length > historyLimit ? `<button class="btn btn-ghost btn-block" data-action="more-history">Show more (${history.length - historyLimit} left)</button>` : ""}`
        : emptyState("clock", "No sessions in this period", "Try another week or month."), { iconName: "clock" })}
      `}`;
  },
  onClick(action, target) {
    switch (action) {
      case "range": range = target.dataset.v; offset = 0; historyLimit = 25; break;
      case "shift": offset = Math.min(0, offset + Number(target.dataset.v)); historyLimit = 25; break;
      case "more-history": historyLimit += 50; break;
      case "export-csv": exportCsv(); return true;
      case "delete-session":
        confirmBox("Delete this session? Your stats will be updated.", { title: "Delete session?" }).then((ok) => {
          if (ok) update((s) => (s.sessions = s.sessions.filter((x) => x.id !== target.dataset.id)));
        });
        return true;
      default: return false;
    }
    this.rerender();
    return true;
  },
};

export { exportCsv };
