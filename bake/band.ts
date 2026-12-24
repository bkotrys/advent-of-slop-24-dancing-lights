// Every note and noise of the town, computed sample by sample. `pnpm bake` writes them to public/a/band.mp3.

export const RATE = 44100;
/** One time through: 16 bars of 4 beats, half a second each. */
export const LOOP = 32 * RATE;
const TAU = Math.PI * 2, BEAT = RATE / 2;
const rnd = (): number => Math.random() * 2 - 1;
const hz = (m: number): number => 440 * 2 ** ((m - 69) / 12);
const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));

/** Rings at f when it is struck. */
const reson = (f: number, bw: number): ((x: number, at?: number) => number) => { let y1 = 0, y2 = 0; const r = Math.exp((-Math.PI * bw) / RATE); return (x, at = f) => { const y = (1 - r) * x * 2 + 2 * r * Math.cos((TAU * at) / RATE) * y1 - r * r * y2; y2 = y1; y1 = y; return y; }; };
const high = (f: number): ((x: number) => number) => { const a = Math.exp((-TAU * f) / RATE); let lp = 0; return (x) => { lp = lp * a + x * (1 - a); return x - lp; }; };
const low = (f: number): ((x: number, at?: number) => number) => { let y = 0; return (x, at = f) => (y += (x - y) * (1 - Math.exp((-TAU * at) / RATE))); };
const fill = (seconds: number, f: (t: number, i: number) => number): Float32Array => Float32Array.from({ length: Math.floor(seconds * RATE) }, (_, i) => f(i / RATE, i));
type Formant = [f: number, bw: number, gain: number];
const vowel = (list: Formant[], f: number): number => list.reduce((s, [c, w, g]) => s + g / (1 + ((f - c) / w) ** 2), 0);

/** Adds up the overtones of a tone: how loud each one is may change all the time, and none is ever above hearing. */
const tone = (seconds: number, pitch: (t: number) => number, loud: (n: number, f: number, t: number) => number, env: (t: number) => number, most = 60): Float32Array => {
  const out = new Float32Array(Math.floor(seconds * RATE)), f0 = pitch(0), N = Math.min(most, Math.floor(15000 / f0)), phase = new Float64Array(N + 1).map(() => Math.random()), gain = new Float64Array(N + 1), slope = new Float64Array(N + 1), B = 128;
  for (let n = 1; n <= N; n++) gain[n] = loud(n, n * f0, 0);
  for (let i = 0; i < out.length; i += B) {
    const t = i / RATE, t2 = (i + B) / RATE, f = pitch(t), end = Math.min(B, out.length - i);
    for (let n = 1; n <= N; n++) { slope[n] = (loud(n, n * f, t2) - gain[n]!) / B; const d = (n * f) / RATE; let p = phase[n]!, g = gain[n]!; for (let k = 0; k < end; k++) { out[i + k]! += Math.sin(TAU * p) * g; p += d; g += slope[n]!; } phase[n] = p % 1; gain[n] = g; }
  }
  for (let i = 0; i < out.length; i++) out[i]! *= env(i / RATE);
  return out;
};
const adsr = (len: number, a: number, r: number, sag = 0): ((t: number) => number) => (t) => clamp(t / a) * (1 - sag * clamp(t / len)) * (t > len ? Math.exp(-(t - len) / r) : 1);
/** A plucked string: a burst of noise that goes round and round, a little duller each time. */
const pluck = (f: number, seconds: number, bright: number, last: number, body: Formant[]): Float32Array => {
  const n = RATE / f, line = new Float32Array(Math.ceil(n) + 2), lp = low(1200 + bright * 9000), box = body.map(([c, w]) => reson(c, w)); for (let i = 0; i < line.length; i++) line[i] = lp(rnd()) - (i > line.length * 0.13 ? 0 : 0);
  let w = 0, was = 0; const size = Math.floor(n), frac = n - size, ap = (1 - frac) / (1 + frac), loss = 0.001 ** (1 / (f * last)); let x1 = 0, y1 = 0;
  return fill(seconds, () => { const x = line[w]!, s = (x * (0.5 + bright * 0.42) + was * (0.5 - bright * 0.42)) * loss; was = x; const y = ap * s + x1 - ap * y1; x1 = s; y1 = y; line[w] = y; w = (w + 1) % size; let o = x * 0.55; body.forEach(([, , g], i) => { o += box[i]!(x) * g; }); return o; });
};
const modes = (list: (readonly [number, number, number])[], t: number): number => list.reduce((s, [f, a, d]) => s + a * Math.sin(TAU * f * t) * Math.exp(-d * t), 0);

// ---- The tune ----
const CHORD: Record<string, number[]> = { Dm: [62, 65, 69], Gm: [62, 67, 70], A7: [61, 64, 67, 69], F: [60, 65, 69], C7: [60, 64, 67, 70], D7: [62, 66, 69, 72] };
const BARS = ['Dm', 'Dm', 'Gm', 'A7', 'Dm', 'Gm', 'A7', 'Dm', 'F', 'C7', 'F', 'D7', 'Gm', 'Dm', 'A7', 'Dm'], ROOT: Record<string, number> = { Dm: 38, Gm: 43, A7: 45, F: 41, C7: 36, D7: 38 };
type Note = [number | null, number];
const TUNE: Note[] = [
  [74, 0.5], [76, 0.5], [77, 0.5], [76, 0.5], [74, 1], [69, 1], [77, 0.5], [79, 0.5], [81, 0.5], [79, 0.5], [77, 1], [74, 1], [82, 0.5], [81, 0.5], [79, 0.5], [77, 0.5], [79, 0.5], [77, 0.5], [76, 0.5], [74, 0.5], [73, 0.5], [76, 0.5], [79, 0.5], [82, 0.5], [81, 2],
  [74, 0.25], [76, 0.25], [77, 0.25], [76, 0.25], [74, 0.5], [77, 0.5], [81, 1], [77, 1], [82, 0.25], [81, 0.25], [79, 0.25], [77, 0.25], [79, 0.5], [82, 0.5], [86, 1], [82, 1], [81, 0.5], [79, 0.5], [77, 0.5], [76, 0.5], [73, 0.5], [76, 0.5], [69, 0.5], [73, 0.5], [74, 1], [69, 0.5], [69, 0.5], [74, 1], [null, 1],
  [81, 1.5], [84, 0.5], [81, 0.5], [77, 0.5], [72, 1], [79, 1.5], [82, 0.5], [79, 0.5], [76, 0.5], [72, 1], [77, 0.5], [79, 0.5], [81, 0.5], [82, 0.5], [84, 1], [81, 1], [78, 0.5], [81, 0.5], [84, 0.5], [81, 0.5], [78, 1], [74, 1],
  [79, 0.5], [82, 0.5], [86, 1], [82, 0.5], [79, 0.5], [74, 1], [77, 0.5], [81, 0.5], [86, 1], [81, 0.5], [77, 0.5], [74, 1], [76, 0.25], [77, 0.25], [76, 0.25], [74, 0.25], [73, 0.5], [76, 0.5], [79, 0.5], [76, 0.5], [73, 0.5], [69, 0.5], [74, 1], [81, 0.5], [81, 0.5], [86, 1], [null, 1],
];

/** A stem: what one of them plays, going round without a seam. */
class Stem {
  readonly d = new Float32Array(LOOP);
  add(beat: number, s: Float32Array, g = 1): void { const at = Math.round((beat + (Math.random() - 0.5) * 0.012) * BEAT) + LOOP; for (let i = 0; i < s.length; i++) this.d[(at + i) % LOOP]! += s[i]! * g; }
}
const memo = new Map<string, Float32Array>();
const once = (key: string, make: () => Float32Array): Float32Array => { let s = memo.get(key); if (!s) memo.set(key, (s = make())); return s; };

// ---- Who plays what ----
/** The cow: a moo with a very good sense of time. */
const moo = (m: number, beats: number): Float32Array => once(`moo${m}${beats}`, () => { const len = beats * 0.5 * 0.9, f = hz(m); return tone(len + 0.12, (t) => f * (1 - 0.06 * Math.exp(-t * 28) + 0.012 * Math.sin(TAU * 5 * t) * clamp(t * 3)), (n, q, t) => { const o = clamp(t / 0.09) * (1 - 0.6 * clamp((t - len * 0.5) / (len * 0.6))); return (1 / n ** 0.85) * (0.12 + vowel([[230, 110, 1.3], [380 + 330 * o, 130, 1.25 * (0.35 + o)], [760 + 380 * o, 160, 0.75 * o], [2300, 350, 0.1 * o]], q)); }, adsr(len, 0.008, 0.03, 0.35), 46); });
const bass = (): Stem => { const s = new Stem(); BARS.forEach((c, b) => { const r = ROOT[c]!, next = ROOT[BARS[(b + 1) % 16]!]!, lead = next > r ? next - 1 : next + 1; for (const [at, m, l] of [[0, r, 0.75], [0.75, r, 0.25], [1, r + 12, 0.5], [1.5, r + 7, 0.5], [2, r, 0.75], [2.75, r, 0.25], [3, r + 12, 0.5], [3.5, b % 4 === 3 ? lead + 12 : lead, 0.5]] as const) s.add(b * 4 + at, moo(m, l), l < 0.3 ? 0.7 : 1); }); return s; };

const kick = (): Float32Array => once('kick', () => { let p = 0; const n = low(3000); return fill(0.42, (t) => { p += (46 + 130 * Math.exp(-t * 34)) / RATE; return Math.sin(TAU * p) * Math.exp(-t * 8.5) * 1.1 + modes([[183, 0.24, 24], [412, 0.15, 32], [697, 0.09, 40], [1130, 0.05, 60]], t) + n(rnd()) * Math.exp(-t * 170) * 0.7; }); });
/** Lid on bin. */
const clash = (v: number): Float32Array => once(`clash${v}`, () => { const hp = high(900), fs = [523, 811, 1187, 1490, 1931, 2477, 3163, 4021, 5230, 6890].map((f) => [f * (1 + 0.03 * v), 0.16 + 0.1 * Math.random(), 9 + f / 420] as const); const body = low(900); return fill(0.5, (t) => modes(fs, t) * 0.75 + hp(rnd()) * (Math.exp(-t * 26) * 0.9 + Math.exp(-t * 9) * 0.16) + modes([[212, 0.65, 22], [331, 0.4, 27]], t) + body(rnd()) * Math.exp(-t * 60)); });
const hat = (open: boolean): Float32Array => once(`hat${open}`, () => { const hp = high(6200), a = reson(8300, 900), b = reson(6400, 500); return fill(open ? 0.28 : 0.07, (t) => { const n = rnd(); return (hp(n) * 0.7 + a(n) * 1.6 + b(n) * 1.1) * Math.exp(-t * (open ? 14 : 70)); }); });
const tom = (f: number): Float32Array => once(`tom${f}`, () => { let p = 0; return fill(0.4, (t) => { p += (f * (1 + 0.5 * Math.exp(-t * 30))) / RATE; return Math.sin(TAU * p) * Math.exp(-t * 11) + modes([[f * 2.76, 0.3, 26], [f * 5.4, 0.2, 34]], t) + rnd() * Math.exp(-t * 200) * 0.3; }); });
const drums = (): Stem => { const s = new Stem(); for (let b = 0; b < 16; b++) { const end = b % 8 === 7, o = b * 4; for (let q = 0; q < 4; q++) { if (!(end && q === 3)) s.add(o + q, kick(), q % 2 ? 0.85 : 1); if (q % 2) s.add(o + q, clash(q === 1 ? 0 : 1), 0.62); s.add(o + q + 0.5, hat(true), 0.4); for (const e of [0.25, 0.75]) s.add(o + q + e, hat(false), e === 0.25 ? 0.2 : 0.3); } if (b % 2) { s.add(o + 2.75, kick(), 0.6); s.add(o + 3.75, clash(2), 0.18); } if (end) for (const [t, f] of [[3, 190], [3.25, 190], [3.5, 140], [3.75, 105]] as const) s.add(o + t, tom(f), 0.9); } return s; };

const reed = (m: number, beats: number, wide = 1): Float32Array => once(`reed${m}|${beats}|${wide}`, () => { const len = beats * 0.5 * 0.92, out = new Float32Array(Math.floor((len + 0.1) * RATE)); for (const [c, g] of [[-7 * wide, 0.8], [0, 1], [8 * wide, 0.8]] as const) { const f = hz(m) * 2 ** (c / 1200), s = tone(len + 0.1, (t) => f * (1 - 0.008 * Math.exp(-t * 60)), (n, q) => (n % 2 ? 1 : 0.72) / n ** 0.72 * (0.25 + vowel([[650, 380, 0.5], [1700, 700, 1], [3100, 900, 0.7]], q)), adsr(len, 0.016, 0.022), 34); for (let i = 0; i < out.length; i++) out[i]! += s[i]! * g; } return out; });
const accordion = (): Stem => { const s = new Stem(); let at = 0; for (const [m, l] of TUNE) { if (m !== null) { if (l >= 1 && at % 2 === 0) { s.add(at, reed(m + 1, 0.12), 0.6); s.add(at + 0.12, reed(m, l - 0.12), 1); } else s.add(at, reed(m, l), 1); if (l >= 0.5) s.add(at, reed(m - 12, l), 0.38); } at += l; } BARS.forEach((c, b) => { for (const o of [0.5, 1.5, 2.5, 3.5]) for (const m of CHORD[c]!) s.add(b * 4 + o, reed(m - 12, 0.32), 0.26); }); return s; };

const horn = (m: number, beats: number, fall = 0): Float32Array => once(`horn${m}|${beats}|${fall}`, () => { const len = beats * 0.5 * 0.85, f = hz(m); return tone(len + 0.12 + fall * 0.3, (t) => f * (1 - 0.05 * Math.exp(-t * 45)) * 2 ** ((fall && t > len ? -(t - len) * 34 : 0) / 12) * (1 + 0.006 * Math.sin(TAU * 5.4 * t) * clamp(t * 4 - 0.6)), (n, q, t) => { const p = clamp(t / 0.035) * (0.55 + 0.45 * Math.exp(-t * 7)) * (t > len ? 0.6 : 1); return n ** (-0.45 - 1.6 * (1 - p)) * (0.3 + vowel([[1250, 650, 1], [2500, 900, 0.45]], q)); }, adsr(len, 0.011, fall ? 0.09 : 0.035), 40); });
/** The whistle has a pea in it. */
const whistle = (beats: number): Float32Array => once(`whistle${beats}`, () => { const len = beats * 0.5 * 0.8, air = reson(2500, 300); let p = 0; return fill(len + 0.05, (t) => { const w = Math.sin(TAU * 38 * t); p += (2480 + 90 * w + 120 * clamp(t * 30)) / RATE; return (Math.sin(TAU * p) * (0.62 + 0.38 * w) + 0.3 * Math.sin(TAU * p * 1.012) + air(rnd()) * 0.8) * adsr(len, 0.008, 0.012)(t); }); });
const brass = (): Stem => { const s = new Stem(); BARS.forEach((c, b) => { const ch = CHORD[c]!.slice(-3), o = b * 4, hit = (at: number, l: number, g: number, f = 0): void => { ch.forEach((m, i) => s.add(o + at, horn(m - (i === 2 ? 12 : 0), l, f), g)); s.add(o + at, horn(ch[1]! - 12, l, f), g * 0.8); }; if (b % 4 === 3) { hit(0, 0.4, 1); hit(0.75, 0.4, 0.9); hit(1.5, 1.6, 1, 1); } else if (b % 2) { hit(0.5, 0.4, 0.9); hit(1.5, 0.4, 0.9); hit(2.5, 0.35, 0.8); hit(3, 0.35, 1); } else { hit(0, 0.7, 1); hit(2.75, 0.35, 0.8); hit(3.5, 0.4, 1); } if (b % 4 === 1 || b % 4 === 3) for (const [t, l] of [[2, 0.25], [2.5, 0.25], [2.75, 0.25], [3.25, 0.25], [3.5, 0.5]] as const) if (b % 4 === 3 || t > 2.6) s.add(o + t, whistle(l), 0.5); }); return s; };

const banjo = (): Stem => { const s = new Stem(), box: Formant[] = [[420, 90, 0.7], [880, 160, 0.9], [1650, 260, 0.6]]; BARS.forEach((c, b) => { const ch = CHORD[c]!, up = [ch[0]!, ch[1]!, ch[2]!, ch[0]! + 12]; [0, 2, 3, 1, 2, 3, 0, 3, 1, 2, 3, 0, 2, 3, 1, 3].forEach((k, i) => { const m = up[k]!; s.add(b * 4 + i / 4, once(`ban${m}`, () => pluck(hz(m), 0.9, 0.85, 0.75, box)), i % 4 === 0 ? 1 : i % 2 ? 0.55 : 0.72); }); s.add(b * 4, once(`banl${ROOT[c]}`, () => pluck(hz(ROOT[c]! + 12), 1.2, 0.7, 1.1, box)), 0.9); }); return s; };

const singer = (m: number, beats: number, k: number): Float32Array => once(`aah${m}|${beats}|${k}`, () => { const len = beats * 0.5 * 0.93, f = hz(m) * (1 + k * 0.0035), v = 5.1 + k * 0.4, ph = k * 2; return tone(len + 0.2, (t) => f * (1 - 0.03 * Math.exp(-t * 16) + 0.007 * Math.sin(TAU * v * t + ph) * clamp(t * 3)), (n, q, t) => { const o = clamp(t / 0.12); return (1 / n ** 0.9) * (0.05 + vowel([[380 + 380 * o, 90, 1], [900 + 260 * o, 110, 0.7], [2600, 180, 0.28], [3300, 260, 0.18]], q)); }, adsr(len, 0.05, 0.06, 0.15), 40); });
const flush = (): Float32Array => once('flush', () => { const a = reson(420, 200), b = reson(900, 350), c = reson(2100, 900); return fill(2.6, (t) => { const e = clamp(t / 0.12) * Math.exp(-Math.max(0, t - 0.9) * 2.4), sw = Math.sin(TAU * (5 + t * 3) * t), n = rnd(); return (a(n, 380 + 150 * sw - 90 * t) * 1.4 + b(n, 1000 - 260 * t + 200 * sw) + c(n) * 0.5) * e + (t > 1.7 && Math.random() < 0.0009 ? 0.6 : 0) * 0; }); });
const choir = (): Stem => { const s = new Stem(); BARS.forEach((c, b) => { const ch = CHORD[c]!, o = b * 4; for (const [at, l] of b % 2 ? [[0, 1], [1.5, 0.5], [2, 1], [3.5, 0.5]] as const : [[0, 1.5], [1.5, 0.5], [2, 1.9]] as const) ch.forEach((m, i) => { s.add(o + at, singer(m, l, i), 0.8); s.add(o + at, singer(m + (i === 0 ? 12 : 0), l, i + 3), 0.55); }); if (b % 8 === 7) s.add(o + 1.6, flush(), 0.24); }); return s; };

const bar = (m: number): Float32Array => once(`bar${m}`, () => { const f = hz(m); return fill(0.9, (t) => modes([[f, 1, 7], [f * 3.93, 0.45, 22], [f * 9.4, 0.18, 60]], t) + rnd() * Math.exp(-t * 600) * 0.25); });
const bells = (): Stem => { const s = new Stem(); BARS.forEach((c, b) => { const ch = CHORD[c]!, up = [...ch.slice(0, 3), ch[0]! + 12, ch[1]! + 12, ch[2]! + 12].map((m) => m + 12), o = b * 4; if (b % 4 < 2) [0, 1, 2, 3, 4, 3, 2, 1].forEach((k, i) => s.add(o + i / 2, bar(up[k]!), i % 2 ? 0.7 : 1)); else if (b % 4 === 2) [5, 4, 3, 2, 5, 4, 3, 2, 4, 3, 2, 1, 4, 3, 2, 1].forEach((k, i) => s.add(o + i / 4, bar(up[k]!), i % 4 ? 0.6 : 1)); else for (const [t, k] of [[0, 3], [0.5, 3], [1, 4], [1.5, 5], [2, 5], [3, 3]] as const) { s.add(o + t, bar(up[k]!), 1); s.add(o + t, bar(up[Math.max(0, k - 2)]!), 0.6); } }); return s; };

const oom = (m: number, beats: number): Float32Array => once(`oom${m}|${beats}`, () => { const len = beats * 0.5 * 0.8, f = hz(m); return tone(len + 0.15, (t) => f * (1 - 0.04 * Math.exp(-t * 30)), (n, q, t) => { const p = clamp(t / 0.05); return n ** (-1.15 - 1.2 * (1 - p)) * (0.35 + vowel([[240, 150, 1], [520, 240, 0.7]], q)); }, adsr(len, 0.018, 0.05, 0.3), 26); });
const tuba = (): Stem => { const s = new Stem(); BARS.forEach((c, b) => { const r = ROOT[c]!, o = b * 4, f = r >= 43 ? r - 5 : r + 7; if (b % 8 === 7) for (const [t, m] of [[0, 38], [1, 45], [2, 50], [2.5, 48], [3, 46], [3.5, 45]] as const) s.add(o + t, oom(m, t < 2 ? 0.8 : 0.45), 1); else { s.add(o, oom(r, 0.85), 1); s.add(o + 2, oom(f, 0.8), 0.95); if (b % 2) { s.add(o + 3, oom(r, 0.4), 0.8); s.add(o + 3.5, oom(r + 2, 0.4), 0.8); } } }); return s; };

const snap = (): Float32Array => once('snap', () => { const a = reson(1900, 160), b = reson(2850, 260); return fill(0.16, (t) => { const n = rnd() * (Math.exp(-t * 500) + 0.8 * Math.exp(-((t - 0.011) ** 2) * 9e5)); return a(n) * 2.6 + b(n) * 1.8; }); });
const strings = (): Stem => { const s = new Stem(), box: Formant[] = [[280, 70, 1], [470, 90, 0.8], [1100, 260, 0.35]], creep = [0, 3, 6, 7, 6, 3, 1, -1]; BARS.forEach((c, b) => { const r = ROOT[c]! + 12, o = b * 4; (b % 2 ? [0, 7, 6, 5, 4, 3, 2, 1] : creep).forEach((k, i) => { const m = r + k; s.add(o + i / 2, once(`piz${m}`, () => pluck(hz(m), 0.7, 0.35, 0.42, box)), i % 2 ? 0.75 : 1); if (i % 4 === 0) s.add(o + i / 2, once(`piz${m + 12}`, () => pluck(hz(m + 12), 0.6, 0.45, 0.32, box)), 0.55); }); s.add(o + 1, snap(), 0.9); s.add(o + 3, snap(), 0.9); if (b % 4 === 3) s.add(o + 3.5, snap(), 0.7); }); return s; };

const baa = (m: number, beats: number, k = 0): Float32Array => once(`baa${m}|${beats}|${k}`, () => { const len = beats * 0.5 * 0.88, f = hz(m) * (1 + 0.006 * k), q0 = 9.5 + k; return tone(len + 0.08, (t) => f * (1 + 0.035 * Math.sin(TAU * q0 * t + k) * clamp(t * 7) - 0.09 * Math.exp(-t * 26) - 0.05 * clamp((t - len) * 14)), (n, q, t) => { const o = clamp(t / 0.045); return (1 / n ** 0.55) * (0.03 + vowel([[320 + 380 * o, 110, 0.8], [900 + 850 * o, 170, 1], [2650, 260, 0.6], [3900, 500, 0.2]], q)); }, (t) => adsr(len, 0.018, 0.02)(t) * (0.7 + 0.3 * Math.sin(TAU * q0 * t + k + 1)), 44); });
const sheep = (): Stem => { const s = new Stem(); BARS.forEach((c, b) => { const ch = CHORD[c]!, o = b * 4, trio = [ch[0]! - 0, ch[1]!, ch[2]!]; for (const [at, l] of b % 4 === 3 ? [[0, 0.5], [0.5, 0.5], [1, 0.5], [2, 1.7]] as const : [[1.5, 0.5], [2, 0.5], [3, 0.9]] as const) trio.forEach((m, k) => s.add(o + at + 0.015 * k, baa(m, l, k), 0.8)); if (b % 2 === 0) s.add(o, baa(ch[0]!, 0.9, 4), 0.8); }); return s; };

const clapping = (): Float32Array => once('clap', () => { const a = reson(1150, 500), b = reson(2100, 900), h = high(500); return fill(0.35, (t) => { let e = 0; for (const [d, g] of [[0, 0.8], [0.011, 0.9], [0.021, 0.7], [0.03, 1]] as const) if (t >= d) e += g * Math.exp(-(t - d) * (d === 0.03 ? 17 : 190)); const n = h(rnd()); return (a(n) * 1.5 + b(n) + n * 0.22) * e; }); });
const cowbell = (): Float32Array => once('cowbell', () => fill(0.4, (t) => { const q = (f: number): number => Math.sin(TAU * f * t) + Math.sin(TAU * f * 3 * t) / 3.4 + Math.sin(TAU * f * 5.03 * t) / 7; return (q(560) + 0.8 * q(845)) * (0.6 * Math.exp(-t * 45) + 0.4 * Math.exp(-t * 11)); }));
const jingle = (): Float32Array => once('jingle', () => { const a = [6100, 7350, 8800, 10400].map((f) => reson(f, 130)); return fill(0.2, (t) => { const n = rnd() * Math.exp(-t * 60); return a.reduce((s, r) => s + r(n), 0) * 2; }); });
const claps = (): Stem => { const s = new Stem(); for (let b = 0; b < 16; b++) { const o = b * 4; s.add(o + 1, clapping(), 1); s.add(o + 3, clapping(), 1); if (b % 4 === 3) { s.add(o + 3.5, clapping(), 0.8); s.add(o + 2.5, clapping(), 0.6); } for (const [t, g] of [[0, 0.5], [0.5, 0.25], [1, 0.4], [1.75, 0.35], [2.5, 0.45], [3.25, 0.35]] as const) s.add(o + t, cowbell(), g); for (let i = 0; i < 16; i++) s.add(o + i / 4, jingle(), i % 4 === 2 ? 0.5 : 0.18); } return s; };

/** The horn of a small car: two notes that do not quite agree. */
const honk = (m: number, beats: number): Float32Array => once(`honk${m}|${beats}`, () => { const len = beats * 0.5 * 0.82, out = new Float32Array(Math.floor((len + 0.1) * RATE)); for (const [d, g] of [[0, 1], [4.06, 0.8]] as const) { const f = hz(m + d), s = tone(len + 0.1, (t) => f * (1 - 0.06 * Math.exp(-t * 40) - 0.04 * clamp((t - len) * 16)), (n, q) => (n % 2 ? 1 : 0.55) / n ** 0.35 * (0.12 + vowel([[720, 260, 1], [1450, 380, 0.9], [2900, 700, 0.45]], q)), adsr(len, 0.012, 0.03), 34); for (let i = 0; i < out.length; i++) out[i]! += (s[i] ?? 0) * g; } return out; });
const horns = (): Stem => { const s = new Stem(); BARS.forEach((c, b) => { const r = CHORD[c]![0]!, o = b * 4, m = r > 62 ? r - 12 : r; for (const [at, l, k] of b % 4 === 3 ? [[0, 0.4, 0], [0.5, 0.4, 0], [1, 0.4, 5], [2, 0.9, 7], [3, 0.4, 0], [3.5, 0.4, 0]] as const : [[0, 0.7, 0], [1, 0.4, 0], [1.5, 0.4, 0], [2, 0.9, 0], [3, 0.4, 0], [3.5, 0.4, 0]] as const) s.add(o + at, honk(m + k, l), at === 0 || at === 2 ? 1 : 0.7); }); return s; };

const drip = (f: number): Float32Array => once(`drip${f}`, () => { let p = 0; return fill(0.12, (t) => { p += (f * (1 + 1.1 * clamp(t / 0.05))) / RATE; return Math.sin(TAU * p) * Math.exp(-t * 42) * clamp(t / 0.002); }); });
/** Water on strings: up and down the chord, and a drop now and then. */
const harp = (): Stem => { const s = new Stem(), box: Formant[] = [[230, 90, 0.8], [620, 200, 0.7], [1900, 600, 0.35]]; BARS.forEach((c, b) => { const ch = CHORD[c]!, o = b * 4, up = [0, 1, 2].flatMap((k) => ch.slice(0, 3).map((m) => m + 12 * k)); up.sort((x, y) => x - y); const n = up.length, run = b % 4 === 3 ? 32 : 16; for (let i = 0; i < run; i++) { const u = (i / (run === 32 ? 11 : 8)) % 2, k = Math.round((u < 1 ? u : 2 - u) * (n - 1)), m = up[k]!; s.add(o + (i * 4) / run, once(`harp${m}`, () => pluck(hz(m), 1.7, 0.6, 1.5, box)), i % 4 === 0 ? 0.95 : 0.6); } for (const at of [0.75, 2.25, 3.75]) s.add(o + at, drip(900 + 240 * ((b * 3 + Math.round(at)) % 5)), 0.55); }); return s; };

/** A clarinet that laughs: it follows the tune a third above, and slides into the long notes. */
const wood = (m: number, beats: number, bend: number): Float32Array => once(`wood${m}|${beats}|${bend}`, () => { const len = beats * 0.5 * 0.9, f = hz(m), air_ = reson(2300, 900); const d = tone(len + 0.08, (t) => f * 2 ** ((-bend * Math.exp(-t * 15)) / 12) * (1 + 0.009 * Math.sin(TAU * 5.8 * t) * clamp(t * 5 - 0.9)), (n, q, t) => (n % 2 ? 1 : 0.12 + 0.1 * clamp(t * 8)) / n ** (1.05 + 0.5 * Math.exp(-t * 30)) * (0.4 + vowel([[1500, 500, 0.8], [3200, 900, 0.4]], q)), adsr(len, 0.018, 0.03, 0.15), 30); return d.map((v) => v + air_(rnd()) * 0.012 * Math.min(1, Math.abs(v) * 4)); });
const clarinet = (): Stem => { const s = new Stem(), scale = [0, 2, 3, 5, 7, 8, 10], third = (m: number): number => { const d = (((m - 62) % 12) + 12) % 12, k = scale.findIndex((v) => v >= d), at = k < 0 ? 0 : k, up = at + 2; return m - d + scale[up % 7]! + (up > 6 ? 12 : 0); }; let at = 0; for (const [m, l] of TUNE) { if (m !== null) { const q = third(m); if (l >= 1) { s.add(at, wood(q, l, 2.2), 1); } else { s.add(at, wood(q, l * 0.75, 0.3), 0.85); if (l === 0.5 && at % 4 === 1.5) for (const [k, d] of [[0, 1], [1, 0]] as const) s.add(at + 0.25 + k * 0.125, wood(q + d * 2, 0.125, 0), 0.6); } } at += l; } return s; };

// ---- Noises ----
const noises = (): Record<string, [number, Float32Array]> => {
  const slide = (from: number, to: number, len: number, wob = 0): Float32Array => { let p = 0; const air = reson(1500, 700); return fill(len + 0.06, (t) => { const u = clamp(t / len), f = from * (to / from) ** u * (1 + wob * Math.sin(TAU * 6.5 * t)); p += f / RATE; return (Math.sin(TAU * p) + 0.16 * Math.sin(TAU * 2 * p) + air(rnd(), f) * 0.5) * adsr(len, 0.03, 0.02)(t); }); };
  const crowd = ((): Float32Array => { const out = new Float32Array(3.4 * RATE); for (let v = 0; v < 26; v++) { const f = 190 + Math.random() * 330, at = Math.random() * 0.4, up = 1.15 + Math.random() * 0.5, l = 1.6 + Math.random() * 1.2, s = tone(l, (t) => f * (1 + (up - 1) * Math.sin(Math.PI * clamp(t / l)) + 0.012 * Math.sin(TAU * (5 + v % 3) * t)), (n, q, t) => (1 / n ** 0.8) * (0.04 + vowel([[620, 120, 1], [1250 + 300 * Math.sin(t * 3 + v), 170, 0.8], [2700, 300, 0.4]], q)), (t) => Math.sin(Math.PI * clamp(t / l)) ** 0.7, 22); for (let i = 0; i < s.length; i++) out[Math.floor(at * RATE) + i]! += s[i]!; } const c = clapping(); for (let k = 0; k < 150; k++) { const at = Math.floor((0.3 + Math.random() * 2.6) * RATE), g = 0.35 + Math.random() * 0.5; for (let i = 0; i < c.length && at + i < out.length; i++) out[at + i]! += c[i]! * g * 4; } return out; })();
  const br = reson(1700, 700), br2 = reson(700, 400), rs = [reson(310, 38), reson(720, 50), reson(1330, 80), reson(2480, 140)]; let phase = 0;
  return {
    gasp: [0.55, fill(0.5, (t) => { const n = rnd(), e = clamp(t / 0.03) * Math.exp(-Math.max(0, t - 0.16) * 13); return (br(n, 900 + 2400 * clamp(t / 0.22)) + br2(n) * 0.6) * e; })],
    // Whistling, as people do who have done nothing.
    oops: [0.42, ((): Float32Array => { const out = new Float32Array(1.9 * RATE), air = reson(1800, 260); let p = 0; return out.map((_, i) => { const t = i / RATE, notes: [number, number, number][] = [[0.05, 0.22, 86], [0.3, 0.16, 84], [0.48, 0.16, 82], [0.66, 0.3, 81], [1.05, 0.2, 77], [1.3, 0.42, 81]], n = notes.find(([a, l]) => t >= a && t < a + l); const f = hz(n?.[2] ?? 81) * (1 + 0.012 * Math.sin(TAU * 5.6 * t)); p += f / RATE; const e = n ? clamp((t - n[0]) / 0.03) * clamp((n[0] + n[1] - t) / 0.04) : 0; return (Math.sin(TAU * p) + air(rnd(), f) * 0.9) * e; }); })()],
    whoa: [0.5, slide(420, 1500, 0.75, 0.02)], whee: [0.45, slide(1500, 260, 0.6)],
    thud: [1, fill(0.5, (t) => modes([[52, 1, 13], [83, 0.7, 17], [140, 0.4, 24]], t) + br2(rnd()) * Math.exp(-t * 24) * 1.4)],
    clank: [0.8, fill(1.6, (t) => modes([[196, 0.6, 5], [331, 0.8, 4], [522, 0.7, 4.6], [841, 0.5, 6], [1267, 0.35, 8], [1899, 0.25, 12], [2750, 0.16, 18]], t) + modes([[58, 0.8, 20]], t) + rnd() * Math.exp(-t * 260) * 0.5)],
    clink: [0.5, fill(0.4, (t) => modes([[2310, 1, 26], [3870, 0.7, 34], [5930, 0.5, 46], [8100, 0.2, 60]], t) + modes([[2520, 0.5, 30]], Math.max(0, t - 0.045)) * (t > 0.045 ? 1 : 0))],
    clang: [0.7, clash(4)], honk: [0.6, honk(57, 0.9)],
    splash: [0.7, fill(1.3, (t) => { const e = clamp(t / 0.015) * (Math.exp(-t * 7) + 0.25 * Math.exp(-t * 2.4)); return (br(rnd(), 900 + 2200 * Math.exp(-t * 5)) + br2(rnd()) * 0.8) * e * (0.8 + 0.3 * rnd() * Math.exp(-t)); })], clack: [0.6, fill(0.3, (t) => modes([[410, 1, 45], [873, 0.8, 60], [1530, 0.6, 85], [2710, 0.3, 120]], t) + rnd() * Math.exp(-t * 400))],
    creak: [0.4, fill(0.9, (t) => { const u = t / 0.9; phase += (30 + 90 * Math.sin(Math.PI * u)) / RATE; let x = 0; if (phase > 1) { phase -= 1; x = 0.6 + Math.random() * 0.6; } return (rs[0]!(x) + rs[1]!(x) + rs[2]!(x) * 0.8 + rs[3]!(x) * 0.5) * Math.sin(Math.PI * u) ** 0.7; })],
    ding: [0.6, ((): Float32Array => { const out = new Float32Array(1.6 * RATE); [86, 90, 93, 98].forEach((m, k) => { const b = bar(m), at = Math.floor(k * 0.07 * RATE); for (let i = 0; i < b.length; i++) out[at + i]! += b[i]!; }); return out; })()],
    lamp: [0.8, fill(0.7, (t) => modes([[92, 1, 14], [184, 0.5, 20], [1240, 0.3, 60], [3100, 0.2, 90]], t) + rnd() * Math.exp(-t * 300) * 0.8 + 0.25 * Math.sin(TAU * 118 * t) * clamp(t * 6) * Math.exp(-t * 4))],
    swoosh: [0.7, fill(2.6, (t) => { const u = t / 2.6, e = Math.sin(Math.PI * u) ** 1.6, f = 1900 * Math.exp(-u * 1.9) + 160; return (br(rnd(), f) * 1.5 + br2(rnd(), f * 0.5) + 0.3 * Math.sin(TAU * (150 * t - 18 * t * t)) * (0.6 + 0.4 * Math.sin(TAU * 11 * t))) * e; })],
    tinkle: [0.5, ((): Float32Array => { const out = new Float32Array(9 * RATE); for (let k = 0; k < 220; k++) { const at = Math.floor((Math.random() ** 0.8) * 8.2 * RATE), f = 2200 + Math.random() * 5200, g = 0.2 + Math.random() * 0.8; for (let i = 0; i < 0.35 * RATE && at + i < out.length; i++) { const t = i / RATE; out[at + i]! += g * (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 1.61 * t)) * Math.exp(-t * 22); } } return out; })()],
    cheer: [0.8, crowd],
    moo: [0.8, tone(1.7, (t) => 118 * (1 + 0.16 * Math.sin(Math.PI * clamp(t / 1.6)) - 0.1 * clamp((t - 1) * 1.4)), (n, q, t) => { const o = clamp((t - 0.18) / 0.4) * (1 - 0.5 * clamp((t - 1) * 1.6)); return (1 / n ** 0.75) * (0.05 + vowel([[240, 90, 1], [320 + 360 * o, 110, 1.2 * o + 0.2], [820 + 260 * o, 140, 0.8 * o], [2500, 300, 0.12]], q)); }, (t) => clamp(t / 0.12) * clamp((1.7 - t) / 0.25), 60)],
    // Crickets, two near and one far, and a little wind.
    night: [0.32, ((): Float32Array => { const n = 8 * RATE, out = new Float32Array(n), w = low(420); for (const [f, rate, g, off] of [[4350, 2, 0.5, 0.1], [4720, 1.5, 0.35, 0.37], [3980, 1.125, 0.2, 0.62]] as const) for (let c = 0; c < 8 * rate; c++) for (let k = 0; k < 4; k++) { const at = Math.floor((c / rate + off / rate + k * 0.034) * RATE); for (let i = 0; i < 0.026 * RATE; i++) { const t = i / RATE; out[(at + i) % n]! += g * Math.sin(TAU * f * t) * Math.sin((Math.PI * t) / 0.026) ** 2; } } const air = new Float32Array(n + RATE); for (let i = 0; i < air.length; i++) air[i] = w(rnd()) * 0.5; for (let i = 0; i < n; i++) { const x = clamp(i / RATE); out[i]! += air[i + 0]! * x + (i < RATE ? air[n + i]! * (1 - x) : 0); } return out; })()],
  };
};

const level = (d: Float32Array): number => { let s = 0; for (const v of d) s += v * v; return Math.sqrt(s / d.length); };
/** Everything, each at the loudness it should have. */
export const play = (): { stems: Record<string, Float32Array>; noises: Record<string, Float32Array> } => {
  const want: [string, () => Stem, number][] = [['bass', bass, 0.15], ['drums', drums, 0.14], ['accordion', accordion, 0.115], ['brass', brass, 0.1], ['banjo', banjo, 0.085], ['choir', choir, 0.085], ['bells', bells, 0.07], ['tuba', tuba, 0.13], ['strings', strings, 0.1], ['sheep', sheep, 0.085], ['claps', claps, 0.07], ['horns', horns, 0.085], ['harp', harp, 0.08], ['clarinet', clarinet, 0.1]];
  const stems: Record<string, Float32Array> = {}, out: Record<string, Float32Array> = {};
  for (const [name, make, loud] of want) { const { d } = make(), g = loud / level(d); let top = 0; for (let i = 0; i < d.length; i++) { const v = d[i]! * g, a = Math.abs(v); d[i] = a > 0.6 ? Math.sign(v) * (0.6 + 0.39 * Math.tanh((a - 0.6) / 0.39)) : v; top = Math.max(top, a); } stems[name] = d; console.log(name.padEnd(10), 'peak before', top.toFixed(2)); }
  for (const [name, [peak, d]] of Object.entries(noises())) { let top = 1e-6; for (const v of d) top = Math.max(top, Math.abs(v)); out[name] = d.map((v) => (v * peak) / top); }
  return { stems, noises: out };
};
