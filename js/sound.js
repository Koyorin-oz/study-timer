// sound.js — alarm sounds and ambient background sounds.
// Everything is generated live with the Web Audio API, so the app needs
// no audio files (and has no copyright issues).

import { getCustomSound } from "./storage.js";

let ctx = null;

/** Browsers only allow audio after the user clicks something, so we create it lazily. */
function audio() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

/** Play one tone with a quick attack and smooth fade-out */
function tone(freq, start, duration, { type = "sine", gain = 0.3, out } = {}) {
  const ac = audio();
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(g).connect(out);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

const ALARMS = {
  bell(t, out) {
    for (const offset of [0, 1.2]) {
      // A bell = a base note plus slightly "out of tune" overtones
      [[1, 0.35], [2.76, 0.12], [5.4, 0.06]].forEach(([mult, g]) =>
        tone(660 * mult, t + offset, 2.4, { gain: g, out }));
    }
  },
  chime(t, out) {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      tone(f, t + i * 0.16, 1.4, { type: "triangle", gain: 0.25, out }));
  },
  digital(t, out) {
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 3; i++)
        tone(1046, t + r * 0.9 + i * 0.16, 0.1, { type: "square", gain: 0.08, out });
  },
  soft(t, out) {
    tone(523.25, t, 1.6, { gain: 0.25, out });
    tone(659.25, t + 0.35, 1.8, { gain: 0.22, out });
  },
};

let customAudio = null;

export function playAlarm(name, volume = 0.6) {
  if (name === "none") return;
  if (name === "custom") {
    const src = getCustomSound();
    if (src) {
      customAudio?.pause();
      customAudio = new Audio(src);
      customAudio.volume = volume;
      customAudio.play().catch(() => {});
      return;
    }
    name = "bell"; // fall back if nothing uploaded
  }
  try {
    const ac = audio();
    const master = ac.createGain();
    master.gain.value = volume;
    master.connect(ac.destination);
    (ALARMS[name] || ALARMS.bell)(ac.currentTime + 0.05, master);
  } catch {
    /* audio not supported — fail quietly */
  }
}

/* ================= Ambient sounds ================= */

const buffers = {};
/** Make 4 seconds of noise. white = hiss, pink = softer, brown = deep rumble */
function noise(kind) {
  if (buffers[kind]) return buffers[kind];
  const ac = audio();
  const len = ac.sampleRate * 4;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === "white") d[i] = w * 0.5;
    else if (kind === "pink") {
      b0 = 0.997 * b0 + w * 0.029591;
      b1 = 0.985 * b1 + w * 0.032534;
      b2 = 0.95 * b2 + w * 0.048056;
      d[i] = (b0 + b1 + b2 + w * 0.05) * 1.6;
    } else {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
  }
  return (buffers[kind] = buf);
}

function loop(kind, out, filters = []) {
  const ac = audio();
  const src = ac.createBufferSource();
  src.buffer = noise(kind);
  src.loop = true;
  let node = src;
  for (const [type, freq, q] of filters) {
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    if (q) f.Q.value = q;
    node.connect(f);
    node = f;
  }
  node.connect(out);
  src.start();
  return src;
}

/** Short random sound events (rain drops, fire crackles, birds, cups) */
function scheduler(out, everyMs, fn) {
  return setInterval(() => {
    const ac = audio();
    fn(ac, ac.currentTime, out);
  }, everyMs);
}

function burst(ac, t, out, { freq, q = 1, dur = 0.03, gain = 0.2, type = "bandpass" }) {
  const src = ac.createBufferSource();
  src.buffer = noise("white");
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 3);
  src.stop(t + dur + 0.02);
}

const LAYERS = {
  white(out) {
    return { sources: [loop("white", out, [["lowpass", 7000]])], timers: [] };
  },
  rain(out) {
    const sources = [loop("pink", out, [["highpass", 300], ["lowpass", 5000]])];
    const timers = [scheduler(out, 80, (ac, t, o) => {
      for (let i = 0; i < 2; i++)
        if (Math.random() < 0.7)
          burst(ac, t + Math.random() * 0.08, o, { freq: 2000 + Math.random() * 3500, q: 2, dur: 0.02 + Math.random() * 0.03, gain: 0.05 + Math.random() * 0.12 });
    })];
    return { sources, timers };
  },
  fire(out) {
    const sources = [loop("brown", out, [["lowpass", 500]])];
    const timers = [scheduler(out, 120, (ac, t, o) => {
      if (Math.random() < 0.45)
        burst(ac, t + Math.random() * 0.1, o, { freq: 1500 + Math.random() * 3000, type: "highpass", dur: 0.01 + Math.random() * 0.04, gain: 0.15 + Math.random() * 0.45 });
    })];
    return { sources, timers };
  },
  cafe(out) {
    const sources = [loop("pink", out, [["highpass", 180], ["lowpass", 1100]])];
    const timers = [scheduler(out, 700, (ac, t, o) => {
      if (Math.random() < 0.18) {
        const f = 2200 + Math.random() * 1600;
        tone(f, t + Math.random() * 0.5, 0.5, { gain: 0.04, out: o });
        tone(f * 1.5, t + 0.02 + Math.random() * 0.5, 0.35, { gain: 0.02, out: o });
      }
    })];
    return { sources, timers };
  },
  nature(out) {
    const sources = [loop("brown", out, [["lowpass", 900]])];
    const timers = [scheduler(out, 900, (ac, t, o) => {
      if (Math.random() < 0.35) {
        const base = 2600 + Math.random() * 1500;
        const chirps = 2 + Math.floor(Math.random() * 4);
        for (let i = 0; i < chirps; i++) {
          const st = t + i * 0.13 + Math.random() * 0.03;
          const osc = ac.createOscillator();
          const g = ac.createGain();
          osc.frequency.setValueAtTime(base, st);
          osc.frequency.exponentialRampToValueAtTime(base * 1.45, st + 0.07);
          g.gain.setValueAtTime(0.0001, st);
          g.gain.exponentialRampToValueAtTime(0.05, st + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, st + 0.09);
          osc.connect(g).connect(o);
          osc.start(st);
          osc.stop(st + 0.12);
        }
      }
    })];
    return { sources, timers };
  },
};

const playing = {}; // name -> { gain, sources, timers }

/** Set an ambient layer's volume (0 turns it off). Layers can be mixed. */
export function setAmbient(name, volume) {
  const layer = playing[name];
  if (volume <= 0) {
    if (layer) {
      layer.sources.forEach((s) => { try { s.stop(); } catch { /* already stopped */ } });
      layer.timers.forEach(clearInterval);
      layer.gain.disconnect();
      delete playing[name];
    }
    return;
  }
  try {
    const ac = audio();
    if (layer) {
      layer.gain.gain.setTargetAtTime(volume * 0.6, ac.currentTime, 0.1);
      return;
    }
    const gain = ac.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(volume * 0.6, ac.currentTime, 0.3); // fade in
    gain.connect(ac.destination);
    playing[name] = { gain, ...LAYERS[name](gain) };
  } catch {
    /* audio not supported */
  }
}

export const isAmbientPlaying = (name) => Boolean(playing[name]);
export function stopAllAmbient() {
  Object.keys(playing).forEach((n) => setAmbient(n, 0));
}
