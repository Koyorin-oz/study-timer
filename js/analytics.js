// analytics.js — turns raw sessions/tasks into numbers for the dashboard,
// statistics page and the Study Coach.

import { getState } from "./storage.js";
import { PRIORITIES } from "./data.js";
import { addDays, dateKey, daysUntil, fmtMinutes, parseKey, startOfWeek, todayKey } from "./utils.js";

/** { "2026-12-12": 85, ... } total minutes per day */
export function minutesByDay(sessions = getState().sessions) {
  const map = {};
  for (const s of sessions) map[s.date] = (map[s.date] || 0) + s.minutes;
  return map;
}

export const minutesOn = (key) => minutesByDay()[key] || 0;

export function sessionsBetween(fromKey, toKey) {
  return getState().sessions.filter((s) => s.date >= fromKey && s.date <= toKey);
}

export function sumMinutes(sessions) {
  return sessions.reduce((a, s) => a + s.minutes, 0);
}

/** Array of day keys from a start date */
export function dayKeys(start, count) {
  return Array.from({ length: count }, (_, i) => dateKey(addDays(start, i)));
}

export function weekKeys(date = new Date()) {
  return dayKeys(startOfWeek(date), 7);
}

/** Days in a row with at least one session. Today not done yet doesn't break the streak. */
export function streaks() {
  const byDay = minutesByDay();
  const days = Object.keys(byDay).filter((k) => byDay[k] > 0).sort();
  let best = 0, run = 0, prev = null;
  for (const k of days) {
    run = prev && daysBetweenKeys(prev, k) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  }
  let current = 0;
  let cursor = byDay[todayKey()] ? new Date() : addDays(new Date(), -1);
  while (byDay[dateKey(cursor)]) {
    current++;
    cursor = addDays(cursor, -1);
  }
  return { current, best, doneToday: Boolean(byDay[todayKey()]) };
}

const daysBetweenKeys = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 86400000);

export function subjectInfo(id) {
  const s = getState().subjects.find((x) => x.id === id);
  return s ? { name: s.name, color: s.color, type: s.type, qualification: s.qualification } : { name: id ? "Deleted" : "No subject", color: "#94a3b8" };
}

/** Minutes per subject/project for some sessions, biggest first */
export function bySubject(sessions) {
  const map = {};
  for (const s of sessions) map[s.subjectId || ""] = (map[s.subjectId || ""] || 0) + s.minutes;
  return Object.entries(map)
    .map(([id, value]) => ({ id, value, label: subjectInfo(id).name, color: subjectInfo(id).color }))
    .sort((a, b) => b.value - a.value);
}

/** Combine small slices into "Other" so donuts stay readable */
export function topSlices(slices, max = 6) {
  if (slices.length <= max) return slices;
  const top = slices.slice(0, max - 1);
  const rest = slices.slice(max - 1).reduce((a, s) => a + s.value, 0);
  return [...top, { id: "other", label: "Other", value: rest, color: "#94a3b8" }];
}

export function upcomingEvents(type, days = 60) {
  const today = todayKey();
  const until = dateKey(addDays(new Date(), days));
  return getState().events
    .filter((e) => (!type || e.type === type) && e.date >= today && e.date <= until)
    .sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));
}

/* ================= Study Coach =================
   A rule-based assistant: it scores your tasks and looks at your habits
   to suggest what to do next. Runs entirely in the browser. */

export function scoreTask(task, examSubjects) {
  let score = 0;
  if (task.due) {
    const d = daysUntil(task.due);
    if (d < 0) score += 100;
    else if (d === 0) score += 70;
    else if (d === 1) score += 45;
    else if (d <= 7) score += 25 - d;
  }
  score += [30, 15, 5, 0][PRIORITIES[task.priority || "none"]?.rank ?? 3];
  if (task.plannedFor === todayKey()) score += 25;
  if (task.subjectId && examSubjects.has(task.subjectId)) score += 20;
  return score;
}

export function nextBestTask() {
  const { tasks } = getState();
  const examSubjects = new Set(upcomingEvents("exam", 21).map((e) => e.subjectId).filter(Boolean));
  return tasks
    .filter((t) => !t.done)
    .map((t) => ({ t, score: scoreTask(t, examSubjects) }))
    .sort((a, b) => b.score - a.score)[0]?.t || null;
}

export function coachTips() {
  const st = getState();
  const { settings, tasks, subjects } = st;
  const tips = [];
  const today = todayKey();
  const byDay = minutesByDay();
  const weekStart = dateKey(addDays(new Date(), -6));
  const weekSessions = sessionsBetween(weekStart, today);

  // 1. Overdue work
  const overdue = tasks.filter((t) => !t.done && t.due && t.due < today);
  if (overdue.length) {
    tips.push({ icon: "alert", tone: "danger", title: `${overdue.length} overdue task${overdue.length > 1 ? "s" : ""}`, text: `Start with “${overdue[0].title}” — clearing it first takes the pressure off.`, taskId: overdue[0].id });
  }

  // 2. Upcoming exam with little recent revision
  const exam = upcomingEvents("exam", 30)[0];
  if (exam) {
    const d = daysUntil(exam.date);
    const subjMins = exam.subjectId ? sumMinutes(weekSessions.filter((s) => s.subjectId === exam.subjectId)) : null;
    const target = d <= 7 ? 60 : d <= 14 ? 40 : 25;
    tips.push({
      icon: "graduation", tone: d <= 7 ? "danger" : "accent",
      title: `${exam.title} ${d === 0 ? "is today" : d === 1 ? "is tomorrow" : `in ${d} days`}`,
      text: subjMins !== null
        ? `You've revised this for ${fmtMinutes(subjMins)} in the last 7 days. Aim for about ${target} minutes a day until then.`
        : `Link this exam to a subject to get revision tracking. Aim for about ${target} minutes a day.`,
      subjectId: exam.subjectId || "",
    });
  }

  // 3. Daily goal
  const doneToday = byDay[today] || 0;
  const left = settings.dailyGoal - doneToday;
  if (left > 0) {
    const poms = Math.ceil(left / settings.focus);
    tips.push({ icon: "target", tone: "accent", title: `${fmtMinutes(left)} to today's goal`, text: `That's ${poms} focus session${poms > 1 ? "s" : ""} of ${settings.focus} minutes.` });
  } else if (settings.dailyGoal > 0) {
    tips.push({ icon: "sparkle", tone: "success", title: "Daily goal reached", text: `${fmtMinutes(doneToday)} today. Anything more is a bonus — don't skip your breaks.` });
  }

  // 4. A subject you've been neglecting
  const lastStudied = {};
  for (const s of st.sessions) if (s.subjectId) lastStudied[s.subjectId] = s.date > (lastStudied[s.subjectId] || "") ? s.date : lastStudied[s.subjectId];
  const neglected = subjects
    .filter((s) => !s.archived && s.type === "subject")
    .map((s) => ({ s, gap: lastStudied[s.id] ? -daysUntil(lastStudied[s.id]) : Infinity }))
    .filter((x) => x.gap >= 7)
    .sort((a, b) => b.gap - a.gap)[0];
  if (neglected) {
    tips.push({ icon: "book", tone: "warn", title: `Time for ${neglected.s.name}?`, text: neglected.gap === Infinity ? "You haven't logged any time on it yet. One short session keeps it fresh." : `Last studied ${neglected.gap} days ago. A quick review now stops you forgetting.`, subjectId: neglected.s.id });
  }

  // 5. Distractions
  const focusWeek = weekSessions.filter((s) => s.kind === "focus");
  const avgD = focusWeek.length ? focusWeek.reduce((a, s) => a + (s.distractions || 0), 0) / focusWeek.length : 0;
  if (focusWeek.length >= 3 && avgD >= 1.5) {
    tips.push({ icon: "eye", tone: "warn", title: "Distractions are creeping in", text: `About ${avgD.toFixed(1)} per session this week. Try putting your phone in another room for the next one.` });
  }

  // 6. Best time of day
  if (st.sessions.length >= 8) {
    const hours = Array(24).fill(0);
    for (const s of st.sessions) hours[new Date(s.start).getHours()] += s.minutes;
    const best = hours.indexOf(Math.max(...hours));
    const label = new Date(2000, 0, 1, best).toLocaleTimeString(undefined, { hour: "numeric" });
    tips.push({ icon: "zap", tone: "accent", title: `You focus best around ${label}`, text: "Save your hardest work for that time if you can." });
  }

  return tips;
}
