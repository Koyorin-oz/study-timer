// api/plan.js — the "Built-in AI" relay (a Vercel function).
//
// The static app can't hold a provider key, so this function holds one (env var
// GEMINI_API_KEY) and forwards *planner requests only*: the system prompt, model
// and output cap are fixed here, the student's context is whitelisted and size-capped,
// and only a sanitized { summary, sessions } plan goes back. It can't be used as a
// general-purpose chatbot.
//
// Env vars (Vercel → Project → Settings → Environment Variables):
//   GEMINI_API_KEY   required  Google AI Studio key
//   PLANNER_MODEL    optional  default "gemini-3.5-flash-lite"
//   ALLOWED_ORIGINS  optional  extra comma-separated origins, e.g. "https://my.domain"
//
// Rate limits are in-memory per function instance: a cheap first line of defence,
// not a guarantee. Add a Vercel Firewall rate-limit rule on /api/plan for a hard cap.

import { PLANNER_SYSTEM, extractJson } from "../js/prompt.js";

const MODEL = process.env.PLANNER_MODEL || "gemini-3.5-flash-lite";
const API_BASE = process.env.GEMINI_API_BASE || "https://generativelanguage.googleapis.com/v1beta";
const MAX_BODY = 64 * 1024;
const MAX_OUTPUT_TOKENS = 8192; // newer Gemini models may spend part of this on thinking
const WINDOW_MS = 10 * 60 * 1000;
const PER_WINDOW = 8;
const PER_DAY = 40;
const INSTANCE_PER_DAY = 1500;

const BASE_ORIGINS = ["https://koyorin-oz.github.io"];
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

function allowedOrigin(origin, host) {
  if (!origin) return false;
  const extra = (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  return BASE_ORIGINS.includes(origin) || extra.includes(origin) || LOCAL.test(origin) || (host && origin === `https://${host}`);
}

function cors(origin) {
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    vary: "Origin",
  };
}

function reply(status, body, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
}

/* ---------- rate limiting (per instance) ---------- */
const hits = new Map(); // ip -> { window: [timestamps], day, dayCount }
let instanceDay = "", instanceCount = 0;

function limited(ip) {
  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  if (instanceDay !== day) { instanceDay = day; instanceCount = 0; hits.clear(); }
  if (instanceCount >= INSTANCE_PER_DAY) return "The built-in AI has reached today's limit. Try again tomorrow or use your own key.";
  const h = hits.get(ip) || { window: [], dayCount: 0 };
  h.window = h.window.filter((t) => now - t < WINDOW_MS);
  if (h.dayCount >= PER_DAY) return "Daily limit reached for the built-in AI. Try again tomorrow or use your own key.";
  if (h.window.length >= PER_WINDOW) return "Too many plans in a short time. Wait a few minutes.";
  h.window.push(now);
  h.dayCount++;
  instanceCount++;
  hits.set(ip, h);
  if (hits.size > 5000) hits.delete(hits.keys().next().value);
  return "";
}

function clientIp(request) {
  return (request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
}

/* ---------- input / output sanitizing ---------- */
const str = (v, n) => String(v ?? "").slice(0, n);
const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v));
const isTime = (v) => /^\d{1,2}:\d{2}$/.test(String(v));

function cleanContext(c) {
  if (!c || typeof c !== "object" || !c.freeSlots || typeof c.freeSlots !== "object") return null;
  const freeSlots = {};
  for (const [date, times] of Object.entries(c.freeSlots).slice(0, 35)) {
    if (isDate(date)) freeSlots[date] = list(times, 96).filter(isTime);
  }
  if (!Object.keys(freeSlots).length) return null;
  const recent = {};
  for (const [k, v] of Object.entries(c.minutesStudiedLast14DaysBySubject || {}).slice(0, 80)) recent[str(k, 40)] = Number(v) || 0;
  return {
    today: isDate(c.today) ? c.today : "",
    weekday: str(c.weekday, 12),
    sessionMinutes: Number(c.sessionMinutes) || 25,
    maxSessionsPerDay: Math.min(12, Number(c.maxSessionsPerDay) || 4),
    alreadyPlanned: list(c.alreadyPlanned, 300).map((p) => ({ date: str(p?.date, 10), start: str(p?.start, 5), subjectId: str(p?.subjectId, 40), taskId: str(p?.taskId, 40) })),
    subjects: list(c.subjects, 80).map((s) => ({ id: str(s?.id, 40), name: str(s?.name, 80), type: str(s?.type, 20), ...(s?.deadline ? { deadline: str(s.deadline, 10) } : {}) })),
    tasks: list(c.tasks, 200).map((t) => ({ id: str(t?.id, 40), title: str(t?.title, 120), subjectId: str(t?.subjectId, 40), type: str(t?.type, 20), priority: str(t?.priority, 10), due: t?.due ? str(t.due, 10) : null, sessionsLeft: Math.min(50, Number(t?.sessionsLeft) || 0) })),
    events: list(c.events, 120).map((e) => ({ id: str(e?.id, 40), title: str(e?.title, 120), type: str(e?.type, 20), date: str(e?.date, 10), time: e?.time ? str(e.time, 5) : null, subjectId: str(e?.subjectId, 40) })),
    minutesStudiedLast14DaysBySubject: recent,
    freeSlots,
    studentNotes: str(c.studentNotes, 600),
  };
}

function cleanPlan(raw) {
  return {
    summary: str(raw?.summary, 400),
    sessions: list(raw?.sessions, 150).map((s) => ({
      date: str(s?.date, 10), start: str(s?.start, 5),
      subjectId: str(s?.subjectId, 40), taskId: str(s?.taskId, 40), eventId: str(s?.eventId, 40),
      title: str(s?.title, 120), reason: str(s?.reason, 200),
    })),
  };
}

/* ---------- upstream ---------- */
async function askGemini(context) {
  const res = await fetch(`${API_BASE}/models/${encodeURIComponent(MODEL)}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: PLANNER_SYSTEM }] },
      contents: [{ role: "user", parts: [{ text: JSON.stringify(context) }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.4, maxOutputTokens: MAX_OUTPUT_TOKENS },
    }),
    signal: AbortSignal.timeout(45000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("gemini error", res.status, json.error?.message);
    const err = new Error(res.status === 429 ? "The built-in AI is busy right now. Try again in a minute." : "The AI provider returned an error.");
    err.status = res.status === 429 ? 503 : 502;
    throw err;
  }
  return json.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
}

/* ---------- handlers ---------- */
function preflight(request) {
  const origin = request.headers.get("origin");
  if (!allowedOrigin(origin, request.headers.get("host"))) return new Response(null, { status: 403 });
  return new Response(null, { status: 204, headers: cors(origin) });
}

async function plan(request) {
  const origin = request.headers.get("origin");
  if (!allowedOrigin(origin, request.headers.get("host"))) return reply(403, { error: "Origin not allowed." });
  const h = cors(origin);

  if (Number(request.headers.get("content-length") || 0) > MAX_BODY) return reply(413, { error: "Request too large." }, h);
  const text = await request.text();
  if (text.length > MAX_BODY) return reply(413, { error: "Request too large." }, h);
  let body;
  try { body = JSON.parse(text); } catch { return reply(400, { error: "Invalid JSON." }, h); }

  if (!process.env.GEMINI_API_KEY) return reply(503, { error: "The built-in AI isn't configured on the server." }, h);

  const tooMany = limited(clientIp(request));
  if (tooMany) return reply(429, { error: tooMany }, { ...h, "retry-after": "600" });

  if (body?.ping) return reply(200, { ok: true, model: MODEL }, h);

  const context = cleanContext(body?.context);
  if (!context) return reply(400, { error: "Missing planner context (freeSlots)." }, h);

  try {
    const plan = cleanPlan(extractJson(await askGemini(context)));
    return reply(200, { ...plan, model: MODEL }, h);
  } catch (err) {
    if (err.name === "TimeoutError") return reply(504, { error: "The AI took too long. Try again." }, h);
    return reply(err.status || 502, { error: err.status ? err.message : "The AI didn't return a usable plan. Try again." }, h);
  }
}

export default {
  fetch(request) {
    if (request.method === "OPTIONS") return preflight(request);
    if (request.method === "POST") return plan(request);
    return reply(405, { error: "Use POST." }, { allow: "POST, OPTIONS" });
  },
};
