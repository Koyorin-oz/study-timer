// ai.js — talks to an AI provider straight from the browser with the user's
// OWN API key (entered in Settings, stored only on this device).
//
// Why no built-in key: this is a static site on GitHub Pages. Anything shipped
// to the browser is public, so a key in the code would be stolen within hours.
// "Custom" accepts any OpenAI-compatible URL — e.g. OpenRouter, a local Ollama,
// or your own small proxy (Cloudflare Worker) if you'd rather hold the key server-side.

import { getState, getAiKey } from "./storage.js";
import { aiContext, validateAiPlan, plannerSettings } from "./planner.js";

export const PROVIDERS = {
  openai: { label: "OpenAI", model: "gpt-4o-mini", keyUrl: "https://platform.openai.com/api-keys" },
  anthropic: { label: "Anthropic (Claude)", model: "claude-3-5-haiku-latest", keyUrl: "https://console.anthropic.com/settings/keys" },
  gemini: { label: "Google Gemini", model: "gemini-2.0-flash", keyUrl: "https://aistudio.google.com/apikey" },
  custom: { label: "Custom (OpenAI-compatible)", model: "", keyUrl: "" },
};

export function aiConfig() {
  const a = getState().settings.ai;
  const p = PROVIDERS[a.provider] || PROVIDERS.openai;
  return { provider: a.provider in PROVIDERS ? a.provider : "openai", model: a.model.trim() || p.model, baseUrl: a.baseUrl.trim().replace(/\/+$/, ""), key: getAiKey() };
}

export function aiReady() {
  const c = aiConfig();
  if (c.provider === "custom") return Boolean(c.baseUrl && c.model);
  return Boolean(c.key);
}

const SYSTEM = `You are the study-planning assistant inside Focus Studio, a Pomodoro study app.
Build a realistic study timetable from the JSON the user sends.
Hard rules:
- Only use start times listed in "freeSlots" (date -> list of "HH:MM"). Never invent times. Each slot at most once.
- At most "maxSessionsPerDay" sessions per day, counting "alreadyPlanned".
- Every session must be finished before the related task's due date or the day before the related exam/deadline.
- Use the exact ids given (subjectId, taskId, eventId) or "" when not linked.
Good planning:
- Overdue and soon-due work first; spread exam revision over several days (spaced repetition), heavier close to the exam.
- Interleave subjects; avoid the same subject twice in a row; give neglected subjects (few recent minutes) some time.
- Respect "studentNotes".
- Leave some slots free; don't fill every slot if there isn't enough work.
Reply with JSON only, no prose, in this shape:
{"summary": "one or two sentences in the language of studentNotes (English if empty)",
 "sessions": [{"date":"YYYY-MM-DD","start":"HH:MM","subjectId":"","taskId":"","eventId":"","title":"short concrete goal","reason":"why this slot"}]}`;

/** Pull the first JSON object out of a model reply (handles ```json fences and chatter) */
export function extractJson(text) {
  const clean = String(text || "").replace(/```(?:json)?/gi, "");
  const a = clean.indexOf("{"), b = clean.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("The AI didn't return a plan. Try again or use the built-in planner.");
  return JSON.parse(clean.slice(a, b + 1));
}

async function call(system, user, { signal } = {}) {
  const c = aiConfig();
  let url, headers = { "content-type": "application/json" }, body, read;

  if (c.provider === "anthropic") {
    url = "https://api.anthropic.com/v1/messages";
    headers = { ...headers, "x-api-key": c.key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" };
    body = { model: c.model, max_tokens: 4096, system, messages: [{ role: "user", content: user }] };
    read = (j) => j.content?.map((p) => p.text || "").join("");
  } else if (c.provider === "gemini") {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(c.model)}:generateContent`;
    headers = { ...headers, "x-goog-api-key": c.key };
    body = { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: user }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.4 } };
    read = (j) => j.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("");
  } else {
    url = c.provider === "custom" ? `${c.baseUrl}/chat/completions` : "https://api.openai.com/v1/chat/completions";
    if (c.key) headers.authorization = `Bearer ${c.key}`;
    body = { model: c.model, temperature: 0.4, response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: user }] };
    read = (j) => j.choices?.[0]?.message?.content;
  }

  let res;
  try {
    res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal });
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new Error("Couldn't reach the AI provider. Check your connection (or, for a custom URL, that it allows requests from this site).");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = json.error?.message || json.error || res.statusText;
    if (res.status === 401 || res.status === 403) throw new Error(`The AI provider rejected the API key (${res.status}). Check it in Settings → AI planner.`);
    if (res.status === 429) throw new Error("Rate limit or quota reached on your AI account. Wait a bit or check your billing.");
    throw new Error(`AI request failed (${res.status}): ${typeof msg === "string" ? msg : "unknown error"}`);
  }
  return read(json) || "";
}

/** Ask the AI for a plan. Returns { sessions, summary, dropped } — sessions already validated. */
export async function aiPlan({ signal } = {}) {
  const settings = plannerSettings();
  const ctx = aiContext(settings);
  if (!Object.keys(ctx.freeSlots).length) throw new Error("No free time in your availability over this period. Add some hours first.");
  const text = await call(SYSTEM, JSON.stringify(ctx), { signal });
  const raw = extractJson(text);
  const { sessions, dropped } = validateAiPlan(raw, settings);
  return { sessions, dropped, summary: String(raw.summary || "").slice(0, 400) };
}

/** Cheap request to check the key/model work */
export async function testConnection() {
  const text = await call("Reply with JSON only.", 'Return {"ok": true}');
  return extractJson(text).ok === true;
}
