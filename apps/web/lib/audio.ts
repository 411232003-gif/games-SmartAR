"use client";

/**
 * Web Audio SFX synth — no audio assets needed (fully free/offline).
 * All sounds are generated; the AudioContext is created on first user
 * interaction to satisfy mobile autoplay policies.
 */

let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function noiseBurst(dur: number, freq: number, gain = 0.5) {
  const c = ac();
  if (!c) return;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start();
}

function beep(freq: number, dur: number, type: OscillatorType = "square", gain = 0.15, slide = 0) {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), c.currentTime + dur);
  g.gain.setValueAtTime(gain, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
  o.connect(g).connect(c.destination);
  o.start();
  o.stop(c.currentTime + dur);
}

export const sfx = {
  unlock() { ac(); },
  uiClick() { beep(880, 0.06, "square", 0.08); },
  shot() { noiseBurst(0.12, 2600, 0.6); beep(160, 0.1, "sawtooth", 0.25, -80); },
  shotgunBlast() { noiseBurst(0.25, 1400, 0.8); },
  sniperShot() { noiseBurst(0.3, 3200, 0.7); beep(90, 0.28, "sawtooth", 0.3, -50); },
  melee() { noiseBurst(0.08, 4000, 0.3); beep(1200, 0.12, "sine", 0.15, -900); },
  dryFire() { beep(320, 0.05, "square", 0.12); },
  reload() { beep(500, 0.07, "square", 0.1); setTimeout(() => beep(700, 0.07, "square", 0.1), 250); },
  hitConfirm() { beep(1400, 0.08, "sine", 0.18); },
  damaged() { noiseBurst(0.15, 700, 0.5); beep(220, 0.2, "sawtooth", 0.2, -120); },
  eliminated() { beep(400, 0.6, "sawtooth", 0.25, -320); },
  kill() { beep(600, 0.1, "square", 0.15); setTimeout(() => beep(900, 0.15, "square", 0.15), 120); },
  pickup() { beep(700, 0.08, "sine", 0.12); setTimeout(() => beep(1050, 0.1, "sine", 0.12), 90); },
  zoneWarn() { beep(500, 0.25, "square", 0.14); setTimeout(() => beep(500, 0.25, "square", 0.14), 400); },
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.25, "sine", 0.15), i * 140)); },
  countdown() { beep(660, 0.15, "square", 0.14); },
  go() { beep(990, 0.35, "square", 0.18); },
};
