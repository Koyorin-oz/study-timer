// charts.js — simple, good-looking charts drawn as SVG (no chart library needed).
// Each function returns an SVG string you can drop into innerHTML.
// Colours come from CSS variables, so charts follow dark/light mode automatically.

import { esc, fmtMinutes } from "./utils.js";

/** Vertical bar chart. data = [{ label, value, highlight }] (value in minutes) */
export function barChart(data, { height = 200, goal = 0, width = 600 } = {}) {
  if (!data.length) return "";
  const W = width, H = height, top = 16, bottom = 26, left = 36;
  const max = Math.max(goal, ...data.map((d) => d.value), 30);
  const nice = Math.ceil(max / 30) * 30; // round the top up to a multiple of 30 min
  const plotH = H - top - bottom;
  const slot = (W - left) / data.length;
  const barW = Math.min(38, slot * 0.62);
  const y = (v) => top + plotH - (v / nice) * plotH;

  let grid = "";
  for (let i = 0; i <= 3; i++) {
    const v = (nice / 3) * i;
    grid += `<line x1="${left}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="ch-grid"/>
             <text x="${left - 8}" y="${y(v) + 4}" class="ch-axis" text-anchor="end">${v >= 60 ? Math.round(v / 60) + "h" : Math.round(v) + "m"}</text>`;
  }
  const goalLine = goal
    ? `<line x1="${left}" x2="${W}" y1="${y(goal)}" y2="${y(goal)}" class="ch-goal"/>`
    : "";
  const showEvery = data.length > 16 ? Math.ceil(data.length / 10) : 1;
  const bars = data.map((d, i) => {
    const x = left + i * slot + (slot - barW) / 2;
    const h = Math.max(d.value > 0 ? 3 : 0, (d.value / nice) * plotH);
    return `<g class="ch-bar ${d.highlight ? "is-hl" : ""}">
      <title>${esc(d.label)}: ${fmtMinutes(d.value)}</title>
      <rect x="${x}" y="${top}" width="${barW}" height="${plotH}" rx="6" class="ch-track"/>
      <rect x="${x}" y="${top + plotH - h}" width="${barW}" height="${h}" rx="6" class="ch-fill"/>
      ${i % showEvery === 0 ? `<text x="${x + barW / 2}" y="${H - 6}" class="ch-axis" text-anchor="middle">${esc(d.label)}</text>` : ""}
    </g>`;
  }).join("");
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Bar chart">${grid}${goalLine}${bars}</svg>`;
}

/** Donut chart + legend. data = [{ label, value, color }] */
export function donutChart(data, { size = 168 } = {}) {
  const total = data.reduce((a, d) => a + d.value, 0);
  if (!total) return "";
  const r = 60, c = 2 * Math.PI * r;
  let offset = 0;
  const arcs = data.map((d) => {
    const len = (d.value / total) * c;
    const gap = data.length > 1 ? Math.min(3, len * 0.3) : 0;
    const arc = `<circle r="${r}" cx="80" cy="80" fill="none" stroke="${d.color}" stroke-width="18"
      stroke-dasharray="${Math.max(0, len - gap)} ${c}" stroke-dashoffset="${-offset}" stroke-linecap="butt">
      <title>${esc(d.label)}: ${fmtMinutes(d.value)}</title></circle>`;
    offset += len;
    return arc;
  }).join("");
  const legend = data.map((d) => `
    <li><span class="dot" style="background:${d.color}"></span><span class="lg-name">${esc(d.label)}</span>
    <span class="lg-val">${fmtMinutes(d.value)} <em>${Math.round((d.value / total) * 100)}%</em></span></li>`).join("");
  return `<div class="donut">
    <svg viewBox="0 0 160 160" width="${size}" height="${size}" role="img" aria-label="Breakdown chart">
      <g transform="rotate(-90 80 80)">${arcs}</g>
      <text x="80" y="78" text-anchor="middle" class="donut-total">${fmtMinutes(total)}</text>
      <text x="80" y="98" text-anchor="middle" class="ch-axis">total</text>
    </svg>
    <ul class="legend">${legend}</ul>
  </div>`;
}

/** GitHub-style consistency heatmap. days = [{ key, value, label }] oldest → newest, starting on a Monday */
export function heatmap(days, { cell = 20, gap = 4 } = {}) {
  const weeks = Math.ceil(days.length / 7);
  const W = weeks * (cell + gap) + 34, H = 7 * (cell + gap);
  const max = Math.max(...days.map((d) => d.value), 60);
  const level = (v) => (v <= 0 ? 0 : v < max * 0.25 ? 1 : v < max * 0.5 ? 2 : v < max * 0.75 ? 3 : 4);
  const rects = days.map((d, i) => {
    const wk = Math.floor(i / 7), dow = i % 7;
    return `<rect x="${34 + wk * (cell + gap)}" y="${dow * (cell + gap)}" width="${cell}" height="${cell}" rx="3" class="hm hm-${level(d.value)} ${d.future ? "hm-future" : ""}">
      <title>${esc(d.label)}: ${fmtMinutes(d.value)}</title></rect>`;
  }).join("");
  const labels = ["Mon", "", "Wed", "", "Fri", "", ""].map((l, i) =>
    l ? `<text x="0" y="${i * (cell + gap) + cell - 5}" class="ch-axis">${l}</text>` : "").join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="chart heatmap" role="img" aria-label="Consistency heatmap">${labels}${rects}</svg>`;
}

/** Smooth line chart. points = [{ label, value }] */
export function lineChart(points, { height = 180, width = 600 } = {}) {
  if (points.length < 2) return "";
  const W = width, H = height, top = 14, bottom = 26, left = 36;
  const max = Math.max(...points.map((p) => p.value), 60);
  const nice = Math.ceil(max / 60) * 60;
  const plotH = H - top - bottom;
  const step = (W - left - 10) / (points.length - 1);
  const xy = points.map((p, i) => [left + i * step, top + plotH - (p.value / nice) * plotH]);
  // Smooth curve using simple cubic bezier midpoints
  let d = `M${xy[0][0]},${xy[0][1]}`;
  for (let i = 1; i < xy.length; i++) {
    const [x0, y0] = xy[i - 1], [x1, y1] = xy[i];
    const mx = (x0 + x1) / 2;
    d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
  }
  const area = `${d} L${xy.at(-1)[0]},${top + plotH} L${xy[0][0]},${top + plotH} Z`;
  let grid = "";
  for (let i = 0; i <= 2; i++) {
    const v = (nice / 2) * i, yy = top + plotH - (v / nice) * plotH;
    grid += `<line x1="${left}" x2="${W}" y1="${yy}" y2="${yy}" class="ch-grid"/>
             <text x="${left - 8}" y="${yy + 4}" class="ch-axis" text-anchor="end">${Math.round(v / 60)}h</text>`;
  }
  const dots = xy.map(([x, yy], i) => `<circle cx="${x}" cy="${yy}" r="3.5" class="ch-dot"><title>${esc(points[i].label)}: ${fmtMinutes(points[i].value)}</title></circle>`).join("");
  const labels = points.map((p, i) => (i % 2 === 0 || points.length < 8)
    ? `<text x="${xy[i][0]}" y="${H - 6}" class="ch-axis" text-anchor="middle">${esc(p.label)}</text>` : "").join("");
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Trend chart">
    <defs><linearGradient id="lg-area" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="var(--accent)" stop-opacity=".28"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/>
    </linearGradient></defs>
    ${grid}<path d="${area}" fill="url(#lg-area)"/><path d="${d}" class="ch-line"/>${dots}${labels}</svg>`;
}

/** Progress ring (used for goals). progress 0..1 */
export function ring(progress, { size = 120, stroke = 10, label = "", sub = "" } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  return `<div class="ring" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-track" stroke-width="${stroke}" fill="none"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-fill" stroke-width="${stroke}" fill="none"
        stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    </svg>
    <div class="ring-label"><strong>${esc(label)}</strong>${sub ? `<span>${esc(sub)}</span>` : ""}</div>
  </div>`;
}
