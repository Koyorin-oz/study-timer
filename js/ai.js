// ai.js — AI planning for the Planner view.
//
// "builtin" (default) posts the planner context to our relay (api/plan.js on Vercel),
// which holds the shared provider key server-side — no key ever ships to the browser.
// The other providers are bring-your-own-key, called straight from this browser with
// the user's key (stored only on this device). "Custom" accepts any OpenAI-compatible
// URL — e.g. OpenRouter or a local Ollama.

import { getState, getAiKey } from "./storage.js";
import { aiContext, validateAiPlan, plannerSettings } from "./planner.js";
import { PLANNER_SYSTEM, extractJson } from "./prompt.js";

/** The built-in AI relay. Change this one line if the Vercel project lives elsewhere. */
export const BUILTIN_AI_URL = "https://focus-studio-ai.vercel.app/api/plan";

export const PROVIDERS = {
  builtin: { label: "Built-in AI (free, no key)", model: "Gemini Flash-Lite", keyUrl: "" },
  openai: { label: "OpenAI", model: "gpt-4o-mini", keyUrl: "https://platform.openai.com/api-keys" },
  anthropic: { label: "Anthropic (Claude)", model: "claude-3-5-haiku-latest", keyUrl: "https://console.anthropic.com/settings/keys" },
  gemini: { label: "Google Gemini", model: "gemini-2.0-flash", keyUrl: "https://aistudio.google.com/apikey" },
  custom: { label: "Custom (OpenAI-compatible)", model: "", keyUrl: "" },
};

export function aiConfig() {
  const a = getState().settings.ai;
  const provider = a.provider in PROVIDERS ? a.provider : "builtin";
  const p = PROVIDERS[provider];
  if (provider === "builtin") return { provider, model: p.model, baseUrl: "", key: "" };
  return { provider, model: a.model.trim() || p.model, baseUrl: a.baseUrl.trim().replace(/\/+$/, ""), key: getAiKey() };
}

export function aiReady() {
  const c = aiConfig();
  if (c.provider === "builtin") return true;
  if (c.provider === "custom") return Boolean(c.baseUrl && c.model);
  return Boolean(c.key);
}

/** Talk to the built-in relay. Errors carry .relay = true so callers can fall back offline. */
async function callRelay(payload, { signal } = {}) {
  const fail = (msg) => Object.assign(new Error(msg), { relay: true });
  let res;
  try {
    res = await fetch(BUILTIN_AI_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload), signal });
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw fail("Couldn't reach the built-in AI.");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw fail(typeof json.error === "string" ? json.error : `The built-in AI is unavailable (${res.status}).`);
  return json;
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
  const raw = aiConfig().provider === "builtin"
    ? await callRelay({ context: ctx }, { signal })
    : extractJson(await call(PLANNER_SYSTEM, JSON.stringify(ctx), { signal }));
  const { sessions, dropped } = validateAiPlan(raw, settings);
  return { sessions, dropped, summary: String(raw.summary || "").slice(0, 400) };
}

/** Cheap request to check the key/model work */
export async function testConnection() {
  if (aiConfig().provider === "builtin") return (await callRelay({ ping: true })).ok === true;
  const text = await call("Reply with JSON only.", 'Return {"ok": true}');
  return extractJson(text).ok === true;
}
