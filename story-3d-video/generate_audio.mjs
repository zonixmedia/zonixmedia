import fs from 'node:fs';
import path from 'node:path';

const SR = 44100;
const DURATION = 120.0;
const N = Math.floor(SR * DURATION);
const L = new Float32Array(N);
const R = new Float32Array(N);

// Deterministic PRNG for noise/thunder/sparkle SFX
let seed = 987654321;
function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return (seed / 4294967296) * 2 - 1;
}

const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Soft clamp & add stereo sample
function addSample(idx, l, r) {
  if (idx < 0 || idx >= N) return;
  L[idx] += l;
  R[idx] += r;
}

// ---------- Instruments ----------
// Warm ambient pad chord
function playPad(start, dur, midis, gain = 0.045, cutoff = 0.08) {
  const s0 = Math.floor(start * SR);
  const len = Math.floor(dur * SR);
  const freqs = midis.map(midiToFreq);
  let lpL = 0, lpR = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const atk = Math.min(1, t / 1.4);
    const rel = Math.min(1, (dur - t) / 1.8);
    const env = Math.max(0, atk * rel);
    let sigL = 0, sigR = 0;
    for (let k = 0; k < freqs.length; k++) {
      const f = freqs[k];
      const detune = (k % 2 === 0 ? 1.0025 : 0.9975);
      sigL += Math.sin(2 * Math.PI * f * t) * 0.6 + Math.sin(2 * Math.PI * f * 2 * t) * 0.16;
      sigR += Math.sin(2 * Math.PI * f * detune * t) * 0.6 + Math.sin(2 * Math.PI * f * 2 * detune * t) * 0.14;
    }
    lpL += (sigL / freqs.length - lpL) * cutoff;
    lpR += (sigR / freqs.length - lpR) * cutoff;
    addSample(s0 + i, lpL * env * gain, lpR * env * gain);
  }
}

// Felt piano / Music-box hybrid note
function playBellPiano(start, dur, midi, gain = 0.11, pan = 0, bright = 0.32) {
  const s0 = Math.floor(start * SR);
  const len = Math.floor(dur * SR);
  const f = midiToFreq(midi);
  const gL = Math.cos((pan + 1) * Math.PI * 0.25) * gain;
  const gR = Math.sin((pan + 1) * Math.PI * 0.25) * gain;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.012) * Math.exp(-t * (2.1 / Math.max(0.4, dur * 0.65)));
    const w =
      Math.sin(2 * Math.PI * f * t) * 0.72 +
      Math.sin(2 * Math.PI * f * 2 * t) * bright * Math.exp(-t * 3.8) +
      Math.sin(2 * Math.PI * f * 3 * t) * (bright * 0.42) * Math.exp(-t * 6.5) +
      Math.sin(2 * Math.PI * f * 4.02 * t) * (bright * 0.18) * Math.exp(-t * 9.0);
    addSample(s0 + i, w * env * gL, w * env * gR);
  }
}

// Delicate twinkle chime
function playChime(start, midi, gain = 0.075, pan = 0) {
  playBellPiano(start, 2.2, midi, gain, pan, 0.55);
}

// Warm bass pulse
function playBass(start, dur, midi, gain = 0.095) {
  const s0 = Math.floor(start * SR);
  const len = Math.floor(dur * SR);
  const f = midiToFreq(midi);
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.08) * Math.min(1, (dur - t) / 0.25) * Math.exp(-t * 0.65);
    const w = Math.sin(2 * Math.PI * f * t) * 0.8 + Math.sin(2 * Math.PI * f * 2 * t) * 0.2;
    addSample(s0 + i, w * env * gain, w * env * gain);
  }
}

// ---------- Sound Effects ----------
function sfxWhoosh(start, dur, fStart, fEnd, gain = 0.22) {
  const s0 = Math.floor(start * SR);
  const len = Math.floor(dur * SR);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const p = i / len;
    const env = Math.sin(p * Math.PI) ** 1.4;
    const cut = 0.02 + (fStart + (fEnd - fStart) * p) / SR;
    lp += (rand() - lp) * Math.min(0.45, Math.max(0.005, cut));
    const pan = p * 0.8 - 0.4;
    addSample(s0 + i, lp * env * gain * (1 - pan), lp * env * gain * (1 + pan));
  }
}

function sfxBoom(start, dur = 1.6, gain = 0.34) {
  const s0 = Math.floor(start * SR);
  const len = Math.floor(dur * SR);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const sub = Math.sin(2 * Math.PI * (95 * Math.exp(-t * 3.8) + 32) * t) * Math.exp(-t * 2.8);
    lp += (rand() - lp) * 0.055;
    const grit = lp * Math.exp(-t * 4.5) * 0.8;
    const s = (sub + grit) * gain;
    addSample(s0 + i, s, s);
  }
}

function sfxSparkleRun(start, dur, baseMidi = 72, count = 12, gain = 0.07) {
  const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];
  for (let i = 0; i < count; i++) {
    const t = start + (i / count) * dur;
    playChime(t, baseMidi + scale[i % scale.length], gain, (i / count) * 1.4 - 0.7);
  }
}

function sfxRobotBeep(start, f1, f2, dur = 0.14, gain = 0.12) {
  const s0 = Math.floor(start * SR);
  const len = Math.floor(dur * SR);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const p = i / len;
    const f = f1 + (f2 - f1) * p;
    phase += (2 * Math.PI * f) / SR;
    const env = Math.sin(p * Math.PI);
    const s = (Math.sin(phase) * 0.8 + Math.sin(phase * 2) * 0.18) * env * gain;
    addSample(s0 + i, s, s);
  }
}

function sfxBoing(start, gain = 0.18) {
  const s0 = Math.floor(start * SR);
  const len = Math.floor(0.55 * SR);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const f = 180 + Math.sin(t * 28) * 65 * Math.exp(-t * 3.5) + t * 140;
    phase += (2 * Math.PI * f) / SR;
    const env = Math.min(1, t / 0.01) * Math.exp(-t * 4.8);
    const s = Math.sin(phase) * env * gain;
    addSample(s0 + i, s, s);
  }
}

function sfxRainBed(start, end, gain = 0.055) {
  const s0 = Math.floor(start * SR);
  const s1 = Math.floor(end * SR);
  let lp = 0;
  for (let i = s0; i < s1; i++) {
    const t = (i - s0) / SR;
    const dur = end - start;
    const env = Math.min(1, t / 2.2) * Math.min(1, (dur - t) / 2.5);
    lp += (rand() - lp) * 0.16;
    const wind = Math.sin(t * 0.9) * 0.35 + 0.65;
    addSample(i, lp * env * wind * gain, lp * env * (1.1 - wind * 0.25) * gain);
  }
}

function sfxThunder(start, dur = 2.8, gain = 0.28) {
  const s0 = Math.floor(start * SR);
  const len = Math.floor(dur * SR);
  let lp = 0, lp2 = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.05) * Math.exp(-t * 1.15) * (0.7 + 0.3 * Math.sin(t * 13));
    lp += (rand() - lp) * 0.028;
    lp2 += (lp - lp2) * 0.032;
    const crack = t < 0.2 ? rand() * Math.exp(-t * 18) * 0.35 : 0;
    addSample(s0 + i, (lp2 * 4.5 + crack) * env * gain, (lp2 * 4.2 - crack * 0.7) * env * gain);
  }
}

function sfxEnergyHum(start, dur = 7.8, gain = 0.11) {
  const s0 = Math.floor(start * SR);
  const len = Math.floor(dur * SR);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const p = i / len;
    const env = Math.sin(p * Math.PI) ** 0.75;
    const f = 140 + p * 320 + Math.sin(p * 42) * 10;
    phase += (2 * Math.PI * f) / SR;
    const s = (Math.sin(phase) * 0.6 + Math.sin(phase * 1.5) * 0.25 + Math.sin(phase * 2) * 0.15) * env * gain;
    addSample(s0 + i, s, s);
  }
}

function sfxPowerDown(start, dur = 1.6, gain = 0.12) {
  const s0 = Math.floor(start * SR);
  const len = Math.floor(dur * SR);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const p = i / len;
    const f = 480 * Math.pow(0.18, p);
    phase += (2 * Math.PI * f) / SR;
    const env = (1 - p) ** 0.9;
    const s = Math.sin(phase) * env * gain;
    addSample(s0 + i, s, s);
  }
}

function sfxHeartbeat(start, gain = 0.18) {
  sfxBoom(start, 0.32, gain);
  sfxBoom(start + 0.26, 0.28, gain * 0.7);
}

// ---------- Compose the 2-Minute Score ----------

// SCENE 1 (0 - 16.5s): Magical Wonder (F maj -> D min -> Bb maj -> C)
const s1Chords = [
  [0.0, 4.5, [53, 60, 64, 69]], // Fmaj7
  [4.0, 4.8, [50, 57, 60, 64]], // Dm9
  [8.4, 4.5, [46, 53, 58, 62]], // Bbmaj7
  [12.4, 4.2, [48, 55, 60, 64]], // C
];
for (const [st, du, ch] of s1Chords) {
  playPad(st, du, ch, 0.055, 0.06);
  playBass(st, du, ch[0] - 12, 0.065);
}
const s1Mel = [
  [0.8, 72], [1.6, 76], [2.4, 79], [3.2, 77], [4.4, 74], [5.4, 72], [6.2, 69], [7.2, 72],
  [8.8, 74], [9.6, 77], [10.4, 79], [11.2, 81], [12.8, 79], [13.5, 84],
];
s1Mel.forEach(([t, m], i) => playBellPiano(t, 2.4, m, 0.088, (i % 2 ? 0.35 : -0.35)));
// Lamp clicks
playChime(1.6, 84, 0.07, -0.3);
playChime(6.4, 88, 0.07, 0.2);
// Meteor streak!
sfxWhoosh(12.9, 3.6, 1600, 320, 0.24);
sfxSparkleRun(13.2, 2.8, 79, 10, 0.05);

// SCENE 2 (16.5 - 34s): Crash + Playful Comedy!
sfxBoom(16.5, 1.8, 0.38);
sfxSparkleRun(16.6, 1.4, 72, 12, 0.085);
playPad(17.5, 5.0, [53, 57, 60, 65], 0.048, 0.07);
playPad(22.0, 4.2, [55, 59, 62, 67], 0.05, 0.07);
// Curious tiptoe steps + robot beep
[19.2, 20.0, 20.8, 21.6, 22.4, 23.2].forEach((t, i) =>
  playBellPiano(t, 0.65, i % 2 === 0 ? 74 : 77, 0.065, -0.25, 0.2)
);
sfxRobotBeep(22.8, 620, 880, 0.14, 0.11);
// Sneeze buildup & comical glitter blast!
sfxWhoosh(25.2, 0.6, 300, 950, 0.14);
sfxBoom(25.8, 0.65, 0.24);
sfxSparkleRun(25.85, 1.0, 76, 14, 0.08);
sfxBoing(25.95, 0.2);
sfxRobotBeep(26.5, 920, 340, 0.22, 0.1);
// Happy giggle chime & warm heart chords
playPad(28.5, 5.8, [48, 55, 60, 64], 0.052, 0.075);
sfxSparkleRun(30.2, 1.6, 72, 8, 0.065);
sfxRobotBeep(31.2, 520, 780, 0.11, 0.09);
sfxRobotBeep(31.38, 780, 1040, 0.15, 0.09);

// SCENE 3 (34 - 54s): Playful Friendship Montage & Blooming Island!
const s3Chords = [
  [34.0, 5.2, [53, 60, 64, 69]], // Fmaj7
  [39.0, 5.2, [48, 55, 60, 67]], // C
  [44.0, 5.2, [50, 57, 62, 65]], // Dm
  [49.0, 5.2, [46, 53, 58, 62]], // Bb
];
for (const [st, du, ch] of s3Chords) {
  playPad(st, du, ch, 0.056, 0.078);
  playBass(st, du, ch[0] - 12, 0.065);
}
// Bouncy melody
const s3Notes = [
  69, 72, 76, 74, 72, 76, 79, 81, 79, 76, 74, 72, 77, 81, 84, 81, 79, 77, 74, 72,
  76, 79, 81, 84, 79, 76, 74, 77, 79, 76,
];
s3Notes.forEach((m, i) => playBellPiano(34.6 + i * 0.62, 1.5, m, 0.075, Math.sin(i * 0.8) * 0.45, 0.35));
// Failed flight flop!
sfxBoing(37.4, 0.13);
// Lamp #3 rainbow bloom magic!
sfxSparkleRun(43.9, 2.2, 72, 16, 0.095);
playChime(44.0, 88, 0.12, 0);

// SCENE 4 (54 - 72s): Dark Storm Conflict (Dm -> Bb -> Gm -> A7)
sfxRainBed(54.8, 92.0, 0.062);
const s4Chords = [
  [54.0, 4.8, [50, 53, 57, 62]], // Dm
  [58.5, 4.8, [46, 50, 53, 58]], // Bb
  [63.0, 4.8, [43, 50, 55, 58]], // Gm
  [67.5, 4.8, [45, 52, 57, 61]], // A7 tension
];
for (const [st, du, ch] of s4Chords) {
  playPad(st, du, ch, 0.068, 0.052);
  playBass(st, du, ch[0] - 12, 0.095);
}
// Dramatic minor ostinato pulse
for (let i = 0; i < 34; i++) {
  const t = 54.4 + i * 0.5;
  const m = i % 4 === 0 ? 50 : i % 4 === 2 ? 57 : 53;
  playBellPiano(t, 0.9, m, 0.072, (i % 2 ? 0.3 : -0.3), 0.15);
}
sfxThunder(56.5, 3.0, 0.3);
sfxThunder(62.2, 2.6, 0.28);
sfxThunder(68.1, 3.2, 0.32);

// SCENE 5 (72 - 90.5s): Sacrifice & Climax!
const s5Chords = [
  [72.0, 5.2, [50, 53, 57, 64]], // Dm9
  [77.0, 5.2, [46, 53, 58, 62]], // Bbmaj7
  [82.0, 4.8, [48, 55, 60, 64]], // C soaring
  [86.5, 3.8, [45, 52, 57, 60]], // Am fading
];
for (const [st, du, ch] of s5Chords) {
  playPad(st, du, ch, 0.068, 0.06);
  playBass(st, du, ch[0] - 12, 0.09);
}
// Emotional high notes during sacrifice
[[73.5, 74], [75.0, 77], [76.5, 76], [78.2, 72], [79.8, 74], [81.0, 79], [82.6, 81], [84.2, 84], [85.8, 88]]
  .forEach(([t, m]) => playBellPiano(t, 2.6, m, 0.095, 0, 0.25));

sfxEnergyHum(80.2, 7.8, 0.125);
sfxSparkleRun(83.5, 3.5, 69, 14, 0.065);
sfxPowerDown(87.8, 1.8, 0.11);

// SCENE 6 (90.5 - 108.5s): Miracle, Silence Beat & Radiant Revival!
// Sky piercing ascent
sfxWhoosh(90.8, 2.8, 350, 2200, 0.22);
sfxSparkleRun(91.0, 3.0, 72, 18, 0.085);
playPad(91.2, 6.0, [53, 60, 65, 69, 72], 0.065, 0.095);
playChime(93.1, 89, 0.11, 0);

// Quiet tender silence before revival (97.5..103.3)
playBellPiano(98.2, 3.2, 72, 0.09, 0, 0.35);
playBellPiano(100.4, 3.0, 76, 0.09, 0.15, 0.35);
sfxHeartbeat(101.8, 0.15);
sfxHeartbeat(102.7, 0.18);

// REVIVAL CHIME! (103.5s)
sfxBoom(103.5, 1.3, 0.22);
sfxSparkleRun(103.55, 2.2, 72, 20, 0.1);
sfxRobotBeep(103.65, 587, 1175, 0.22, 0.12);
playPad(103.5, 6.2, [48, 55, 60, 64, 67, 72], 0.072, 0.11);
playBass(103.5, 5.5, 36, 0.095);
[[104.2, 79], [104.9, 81], [105.6, 84], [106.4, 88], [107.2, 84]].forEach(([t, m], i) =>
  playBellPiano(t, 2.8, m, 0.1, (i % 2 ? 0.35 : -0.35), 0.42)
);

// SCENE 7 (108.5 - 120s): Warm Heartwarming Finale!
const s7Chords = [
  [108.5, 4.5, [53, 60, 64, 69]], // Fmaj7
  [112.5, 3.5, [55, 62, 67, 71]], // Gmaj7
  [115.6, 4.5, [48, 55, 60, 64, 72]], // Cmaj9 resolve
];
for (const [st, du, ch] of s7Chords) {
  playPad(st, du, ch, 0.062, 0.088);
  playBass(st, du, ch[0] - 12, 0.078);
}
sfxSparkleRun(112.8, 2.8, 72, 16, 0.07);
[[109.2, 76], [110.2, 79], [111.2, 84], [112.4, 83], [113.6, 79], [114.8, 81], [115.8, 84], [116.8, 79], [117.5, 72]]
  .forEach(([t, m]) => playBellPiano(t, 3.4, m, 0.088, 0, 0.38));

// ---------- Master Limiter & Fade ----------
let peak = 0;
for (let i = 0; i < N; i++) {
  const t = i / SR;
  const masterFade = Math.min(1, t / 0.8) * Math.min(1, (DURATION - t) / 1.8);
  L[i] = Math.tanh(L[i] * 1.15) * masterFade;
  R[i] = Math.tanh(R[i] * 1.15) * masterFade;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const norm = peak > 0 ? Math.min(1.0, 0.88 / peak) : 1.0;

// Write 16-bit PCM Stereo WAV
const outPath = path.join(path.dirname(new URL(import.meta.url).pathname), 'soundtrack.wav');
const dataSize = N * 4; // 2 ch * 2 bytes
const buf = Buffer.alloc(44 + dataSize);
buf.write('RIFF', 0);
buf.writeUInt32LE(36 + dataSize, 4);
buf.write('WAVE', 8);
buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20); // PCM
buf.writeUInt16LE(2, 22); // stereo
buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28);
buf.writeUInt16LE(4, 32);
buf.writeUInt16LE(16, 34);
buf.write('data', 36);
buf.writeUInt32LE(dataSize, 40);

for (let i = 0; i < N; i++) {
  buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * norm)) * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * norm)) * 32767), 44 + i * 4 + 2);
}
fs.writeFileSync(outPath, buf);
console.log(`Generated ${outPath} (${(buf.length / (1024 * 1024)).toFixed(2)} MB, peak=${peak.toFixed(2)})`);
