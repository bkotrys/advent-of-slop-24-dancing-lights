import type * as THREE from 'three';
import places from './band.json';
import type { Part } from './dance';

// Every sound was computed in bake/band.ts; there are no recordings.

const RATE = 44100, LOOP = 32;
/** What can be heard from the ship before anybody dances. */
const SHIP: Record<string, number> = { drums: 0.2, bass: 0.26, bells: 0.16 };
type Bus = { gain: GainNode; pan: StereoPannerNode; level: number };

export class Sound {
  readonly ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: RATE });
  private readonly master: GainNode; private readonly music: GainNode; private readonly wet: GainNode; private readonly duck: BiquadFilterNode;
  private readonly bank = new Map<string, AudioBuffer>(); private readonly bus = new Map<string, Bus>();
  private began = -1; private from = 0; private quiet = false;
  private night: GainNode | null = null; private hum: { gain: GainNode; tone: OscillatorNode; ray: GainNode; pitch: OscillatorNode } | null = null;
  /** Things said in the last moment, so that a crowd does not all shout at once. */
  private readonly last = new Map<string, number>();

  constructor() {
    const { ctx } = this;
    // On a phone the music also plays when the ringer is off.
    const session = (navigator as { audioSession?: { type: string } }).audioSession; if (session) session.type = 'playback';
    this.master = ctx.createGain(); this.master.gain.value = 0.85;
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -8; limit.ratio.value = 12; limit.attack.value = 0.003; limit.release.value = 0.16;
    this.master.connect(limit).connect(ctx.destination);
    // A street with houses on one side.
    const n = Math.floor(1.7 * RATE), room = ctx.createBuffer(2, n, RATE);
    for (const c of [0, 1]) { const d = room.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / RATE; y += ((Math.random() * 2 - 1) * Math.exp(-t * 4.6) * (t < 0.014 ? 0 : 1) - y) * 0.55; d[i] = y * (1 - t / 1.7); } for (const [t, g] of [[0.031 + c * 0.007, 0.5], [0.058 - c * 0.009, 0.36], [0.093 + c * 0.012, 0.24]] as const) d[Math.floor(t * RATE)]! += g; }
    const hall = ctx.createConvolver(); hall.buffer = room; this.wet = ctx.createGain(); this.wet.gain.value = 0.34; this.wet.connect(hall).connect(this.master);
    this.duck = ctx.createBiquadFilter(); this.duck.type = 'lowpass'; this.duck.frequency.value = 18000; this.duck.Q.value = 0.8;
    this.music = ctx.createGain(); this.music.gain.value = 0.8; this.duck.connect(this.music); this.music.connect(this.master); const send = ctx.createGain(); send.gain.value = 0.4; this.music.connect(send).connect(this.wet);
  }
  get awake(): boolean { return this.ctx.state === 'running'; }
  get ready(): boolean { return this.bank.size > 0; }

  async learn(): Promise<void> {
    const all = (await this.ctx.decodeAudioData(await (await fetch('./a/band.mp3')).arrayBuffer())).getChannelData(0);
    for (const [name, [at, length]] of Object.entries(places)) { const b = this.ctx.createBuffer(1, length!, RATE); b.copyToChannel(all.slice(at, at! + length!), 0); this.bank.set(name, b); }
  }
  mute(quiet: boolean): void { this.quiet = quiet; this.master.gain.setTargetAtTime(quiet ? 0 : 0.85, this.ctx.currentTime, 0.06); }
  get muted(): boolean { return this.quiet; }

  /** Starts every instrument at once, all of them silent, where the dancers already are. */
  begin(clock: number): void {
    if (this.began >= 0 || !this.awake || !this.ready) return;
    const { ctx } = this, when = ctx.currentTime + 0.08; this.began = when; this.from = clock + 0.08;
    for (const name of ['bass', 'drums', 'accordion', 'brass', 'banjo', 'choir', 'bells', 'tuba', 'strings', 'sheep', 'claps', 'horns', 'harp', 'clarinet']) {
      const src = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner(); src.buffer = this.bank.get(name)!; src.loop = true; gain.gain.value = 0;
      src.connect(gain).connect(pan).connect(this.duck); src.start(when, this.from % LOOP); this.bus.set(name, { gain, pan, level: 0 });
    }
    { const src = ctx.createBufferSource(); src.buffer = this.bank.get('night')!; src.loop = true; this.night = ctx.createGain(); this.night.gain.value = 0; src.connect(this.night).connect(this.master); src.start(); this.night.gain.setTargetAtTime(0.5, ctx.currentTime, 1); }
    // The engine, and the ray that lifts: a saw behind a wall, and a theremin.
    const tone = ctx.createOscillator(), f = ctx.createBiquadFilter(), gain = ctx.createGain(), wob = ctx.createOscillator(), deep = ctx.createGain(); tone.type = 'sawtooth'; tone.frequency.value = 73.4; f.type = 'lowpass'; f.frequency.value = 210; f.Q.value = 5; wob.frequency.value = 6.2; deep.gain.value = 60; wob.connect(deep).connect(f.frequency); gain.gain.value = 0; tone.connect(f).connect(gain).connect(this.master);
    const pitch = ctx.createOscillator(), vib = ctx.createOscillator(), vd = ctx.createGain(), ray = ctx.createGain(); pitch.frequency.value = 294; vib.frequency.value = 6.4; vd.gain.value = 11; vib.connect(vd).connect(pitch.frequency); ray.gain.value = 0; pitch.connect(ray); ray.connect(this.master); ray.connect(this.wet); for (const o of [tone, wob, pitch, vib]) o.start(); this.hum = { gain, tone, ray, pitch };
  }
  /** How far the music is, in the time of the dancers; null while there is none. */
  clock(): number | null { return this.began < 0 || !this.awake ? null : this.ctx.currentTime - this.began + this.from - (this.ctx.outputLatency || this.ctx.baseLatency || 0); }

  /** `parts`: how much each instrument is dancing, and where. */
  update(parts: Map<Part, { on: number; x: number; near: number }>, o: { ship: number; open: number; x: number; hold: number; speed: number; power: number; all: number; hush: number }): void {
    if (this.began < 0) return;
    const t = this.ctx.currentTime; let sum = 0; for (const p of parts.values()) sum += p.on;
    for (const [name, b] of this.bus) { const p = parts.get(name as Part), own = (SHIP[name] ?? 0) * o.open * (1 - o.all), v = Math.max(own, p ? p.on ** 1.4 * (0.5 + 0.5 * p.near) : 0); if (Math.abs(v - b.level) > 0.004) { b.gain.gain.setTargetAtTime(v, t, v > b.level ? 0.03 : 0.07); b.level = v; } if (p) b.pan.pan.setTargetAtTime(Math.max(-0.75, Math.min(0.75, ((v > own ? p.x : o.ship) - o.x) / 9)), t, 0.1); }
    // Few of them play louder than many of them.
    this.music.gain.setTargetAtTime((1.5 / Math.sqrt(1 + 0.62 * Math.max(0, sum - 0.6))) * (1 - o.hush), t, 0.12);
    this.duck.frequency.setTargetAtTime(o.hold > 0.3 ? 900 : 18000, t, 0.12);
    this.night!.gain.setTargetAtTime(0.55 * Math.exp(-sum * 1.1), t, 0.4);
    const h = this.hum!; h.gain.gain.setTargetAtTime(o.power * (0.05 + 0.02 * Math.min(1, o.speed * 0.2)) * Math.exp(-sum * 0.35), t, 0.15); h.tone.frequency.setTargetAtTime(73.4 * (1 + Math.min(0.5, o.speed * 0.04)), t, 0.12);
    h.ray.gain.setTargetAtTime(o.hold > 0.05 ? 0.09 * o.hold : 0, t, 0.05); h.pitch.frequency.setTargetAtTime(294 * 2 ** o.hold, t, 0.22);
  }

  say(name: string, at: THREE.Vector3 | null, eye: number, o: { vol?: number; rate?: number; delay?: number } = {}): void {
    const b = this.bank.get(name), t = this.ctx.currentTime; if (!b || !this.awake) return;
    if (t - (this.last.get(name) ?? -9) < 0.09) return; this.last.set(name, t);
    const src = this.ctx.createBufferSource(), gain = this.ctx.createGain(), pan = this.ctx.createStereoPanner(), far = at ? Math.abs(at.x - eye) : 0; src.buffer = b; src.playbackRate.value = (o.rate ?? 1) * (0.97 + Math.random() * 0.06);
    gain.gain.value = (o.vol ?? 1) / (1 + (far / 7) ** 2); pan.pan.value = at ? Math.max(-0.8, Math.min(0.8, (at.x - eye) / 8)) : 0; src.connect(gain).connect(pan); pan.connect(this.master); pan.connect(this.wet); src.start(t + (o.delay ?? 0));
  }
}
