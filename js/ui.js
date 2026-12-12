// ui.js — reusable pieces of interface: toasts, modals, confirm boxes, notifications.

import { icon } from "./icons.js";
import { getState } from "./storage.js";
import { esc, formData } from "./utils.js";

/* ---------- Toasts (small messages bottom-right) ---------- */
export function toast(message, { type = "info", action, onAction, duration = 3800 } = {}) {
  const root = document.getElementById("toasts");
  const el = document.createElement("div");
  el.className = `toast toast-${type}`;
  el.setAttribute("role", "status");
  el.innerHTML = `<span>${esc(message)}</span>${action ? `<button class="btn btn-ghost btn-sm">${esc(action)}</button>` : ""}`;
  if (action) el.querySelector("button").onclick = () => { onAction?.(); close(); };
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  const close = () => {
    el.classList.remove("show");
    setTimeout(() => el.remove(), 250);
  };
  setTimeout(close, duration);
}

/* ---------- Modal ----------
   openModal({ title, body, submitText, onSubmit(data, form) })
   - body is HTML (put form fields in it)
   - return false from onSubmit to keep the modal open (e.g. validation error) */
export function openModal({ title, body, submitText = "Save", cancelText = "Cancel", danger = false, onSubmit, onOpen, onClose, wide = false, footer = true }) {
  const root = document.getElementById("modal-root");
  const wrap = document.createElement("div");
  wrap.className = "modal-backdrop";
  wrap.innerHTML = `
    <form class="modal ${wide ? "modal-wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}" novalidate>
      <header class="modal-head">
        <h2>${esc(title)}</h2>
        <button type="button" class="icon-btn" data-close aria-label="Close">${icon("x")}</button>
      </header>
      <div class="modal-body">${body}</div>
      ${footer ? `<footer class="modal-foot">
        <button type="button" class="btn btn-ghost" data-close>${esc(cancelText)}</button>
        ${onSubmit ? `<button type="submit" class="btn ${danger ? "btn-danger" : "btn-primary"}">${esc(submitText)}</button>` : ""}
      </footer>` : ""}
    </form>`;
  const form = wrap.querySelector("form");
  const previouslyFocused = document.activeElement;

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    onClose?.();
    wrap.classList.remove("show");
    document.removeEventListener("keydown", onKey);
    setTimeout(() => wrap.remove(), 200);
    previouslyFocused?.focus?.();
  };
  const onKey = (e) => { if (e.key === "Escape") close(); };

  wrap.addEventListener("mousedown", (e) => { if (e.target === wrap) close(); });
  wrap.querySelectorAll("[data-close]").forEach((b) => (b.onclick = close));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    // Simple validation: highlight empty required fields
    const missing = [...form.querySelectorAll("[required]")].filter((f) => !f.value.trim());
    form.querySelectorAll(".invalid").forEach((f) => f.classList.remove("invalid"));
    if (missing.length) {
      missing.forEach((f) => f.classList.add("invalid"));
      missing[0].focus();
      return;
    }
    const keepOpen = (await onSubmit?.(formData(form), form)) === false;
    if (!keepOpen) close();
  });
  document.addEventListener("keydown", onKey);

  root.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add("show"));
  onOpen?.(form, close);
  setTimeout(() => form.querySelector("input:not([type=hidden]):not([type=checkbox]), select, textarea")?.focus(), 50);
  return close;
}

/** Promise-based confirm box: if (await confirmBox("Delete?")) {...} */
export function confirmBox(message, { title = "Are you sure?", confirmText = "Delete", danger = true } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    openModal({
      title,
      body: `<p class="muted">${esc(message)}</p>`,
      submitText: confirmText,
      danger,
      onSubmit: () => { answered = true; },
      onClose: () => resolve(answered), // closing any other way = "no"
    });
  });
}

/* ---------- Desktop notifications ---------- */
export async function requestNotifications() {
  if (!("Notification" in window)) {
    toast("Your browser doesn't support notifications.", { type: "error" });
    return false;
  }
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") {
    toast("Notifications are blocked. Allow them in your browser's site settings.", { type: "error", duration: 6000 });
    return false;
  }
  return (await Notification.requestPermission()) === "granted";
}

export function notify(title, body) {
  if (!getState().settings.notifications) return;
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    const n = new Notification(title, { body, icon: "favicon.svg", tag: "focus-studio" });
    n.onclick = () => { window.focus(); n.close(); };
  } catch {
    /* some mobile browsers only allow notifications from a service worker */
  }
}

/* ---------- Small HTML helpers for forms ---------- */
export function selectOptions(options, selected) {
  return Object.entries(options)
    .map(([value, label]) => `<option value="${esc(value)}" ${String(value) === String(selected ?? "") ? "selected" : ""}>${esc(label)}</option>`)
    .join("");
}

/** <select> of subjects + projects grouped, with an optional "None" */
export function subjectSelect(name, selected, { none = "No subject" } = {}) {
  const { subjects } = getState();
  const active = subjects.filter((s) => !s.archived);
  const group = (type, label) => {
    const items = active.filter((s) => s.type === type);
    if (!items.length) return "";
    return `<optgroup label="${label}">${items
      .map((s) => `<option value="${s.id}" ${s.id === selected ? "selected" : ""}>${esc(s.name)}${s.qualification ? ` (${esc(s.qualification)})` : ""}</option>`)
      .join("")}</optgroup>`;
  };
  return `<select name="${name}" id="${name}"><option value="">${esc(none)}</option>${group("subject", "Subjects")}${group("project", "Projects")}</select>`;
}

export function emptyState(iconName, title, text, buttonHtml = "") {
  return `<div class="empty">
    <div class="empty-icon">${icon(iconName, 26)}</div>
    <h3>${esc(title)}</h3>
    <p>${esc(text)}</p>
    ${buttonHtml}
  </div>`;
}
