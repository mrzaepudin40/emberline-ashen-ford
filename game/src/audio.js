// Synthesized sound: no audio files, everything is oscillators and
// filtered noise shaped per event. M toggles mute.

let ctx = null;
let muted = false;
let unlocked = false;

export function unlockAudio() { unlocked = true; ensure(); }

function ensure() {
  if (!unlocked) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.1, cutoff = 900, delay = 0) {
  if (muted || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.06),
  move: () => { noise(0.12, 0.04, 500); tone(220, 0.1, 'sine', 0.03, 180); },
  swing: () => noise(0.14, 0.09, 2400),
  hit: () => { noise(0.16, 0.14, 700); tone(140, 0.16, 'square', 0.05, 70); },
  crit: () => { noise(0.22, 0.16, 1200); tone(880, 0.2, 'sawtooth', 0.05, 220); },
  miss: () => tone(520, 0.14, 'sine', 0.05, 300),
  bow: () => { tone(980, 0.12, 'triangle', 0.05, 420); noise(0.1, 0.05, 3000); },
  fire: () => noise(0.45, 0.13, 900),
  heal: () => { tone(523, 0.25, 'sine', 0.07); tone(784, 0.32, 'sine', 0.07, null, 0.09); },
  shield: () => tone(392, 0.3, 'triangle', 0.08, 587),
  vent: () => { noise(0.7, 0.18, 420); tone(70, 0.6, 'sine', 0.14, 40); },
  death: () => tone(330, 0.45, 'sawtooth', 0.05, 55),
  turn: () => tone(440, 0.09, 'triangle', 0.05),
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'triangle', 0.09, null, i * 0.13)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.09, null, i * 0.16)),
};
