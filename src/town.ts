import * as THREE from 'three';
import { FIELD } from './ground';
import { Kit } from './kit';
import type { Rgb } from './kit';
import { bend, clad, cloudy, prop } from './clad';
import { plenty } from './hair';
import { crowd, fir, forest, look, oak, plants } from './nature';
import type { Spot } from './nature';
import { air, noise, scans, solid } from './sdf';
import { quarter } from './quarter';
import tilesOf from './tiles.json';

const some = (a: number): number => (Math.random() * 2 - 1) * a;

/** The beat, the light on the ground and the party, as the shaders see them. */
export const party = { uBeat: { value: 0 }, uParty: { value: 0 }, uPool: { value: new THREE.Vector4(0, 0, 0, 0) } };

type Pane = { x: number; y: number; w: number; h: number; lit: number; seed: number; who?: boolean; awake: number };

/** Rooms behind the glass: walls, a floor, a lamp, curtains, and now and then somebody. */
export class Panes {
  readonly list: Pane[] = [];
  private lit!: THREE.InstancedBufferAttribute;
  add(x: number, y: number, z: number, w: number, h: number, lit: number, who = false): void { this.list.push({ x, y, w, h, lit, seed: Math.random() * 90 + z * 0, who, awake: lit }); this.z.push(z); }
  private readonly z: number[] = [];
  build(): THREE.Mesh {
    const base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(), n = this.list.length;
    g.index = base.index;
    g.setAttribute('position', base.getAttribute('position'));
    g.setAttribute('uv', base.getAttribute('uv'));
    g.setAttribute('iAt', new THREE.InstancedBufferAttribute(new Float32Array(this.list.flatMap((p, i) => [p.x, p.y, this.z[i]!])), 3));
    g.setAttribute('iSize', new THREE.InstancedBufferAttribute(new Float32Array(this.list.flatMap((p) => [p.w, p.h, p.seed, p.who ? 1 : 0])), 4));
    this.lit = new THREE.InstancedBufferAttribute(new Float32Array(this.list.map((p) => p.lit)), 1);
    g.setAttribute('iLit', this.lit);
    g.instanceCount = n;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...air, ...party }, fog: false,
      vertexShader: /* glsl */ `attribute vec3 iAt; attribute vec4 iSize; attribute float iLit; varying vec2 vP; varying vec3 vWorld; varying vec4 vSize; varying float vLit;
        void main(){ vP = position.xy * iSize.xy; vWorld = iAt + vec3(vP, 0.); vSize = iSize; vLit = iLit; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); }`,
      fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vWorld; varying vec4 vSize; varying float vLit; uniform float uLife, uBeat, uParty; uniform vec4 uPool;
        float h(float n){ return fract(sin(n * 91.345) * 47453.5453); }
        float gh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(gh(i), gh(i+vec2(1,0)), f.x), mix(gh(i+vec2(0,1)), gh(i+vec2(1,1)), f.x), f.y); }
        float cap(vec2 p, vec2 a, vec2 b, float r){ vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - r; }
        void main(){
          vec3 ray = normalize(vWorld - cameraPosition); vec2 half_ = vSize.xy * .5; float s = vSize.z;
          // The room: as wide as the wall allows, two and a half metres deep.
          vec3 lo = vec3(-half_.x - .7, -half_.y - .75, -2.6), hi = vec3(half_.x + .7, half_.y + .55, 0.), p = vec3(vP, 0.);
          vec3 t3 = max((lo - p) / ray, (hi - p) / ray); float t = min(t3.x, min(t3.y, t3.z)); vec3 q = p + ray * t;
          vec3 paper = .5 + .32 * cos(6.283 * (h(s) + vec3(0., .12, .3))); paper = mix(vec3(.62, .5, .36), paper, .45);
          vec3 c = paper;
          if (t == t3.y) c = q.y < 0. ? vec3(.22, .13, .07) * (.7 + .5 * gn(vec2(q.x * 14., q.z * 2.))) : vec3(.72, .66, .56);
          else { float stripe = t == t3.x ? q.z : q.x; c *= .86 + .14 * step(.5, fract(stripe * 5.)); c = mix(c, vec3(.3, .2, .12), step(q.y, lo.y + .9) * .7);
            // A picture on the wall, a shelf with books.
            if (t == t3.z) { vec2 f = abs(vec2(q.x - some_x(s), q.y - .25)) - vec2(.28, .2); float e = max(f.x, f.y); c = mix(c, vec3(.16, .09, .04), step(e, .04)); c = mix(c, vec3(.3, .35, .3) * (.6 + .8 * gn(q.xy * 9. + s)), step(e, 0.));
              float shelf = step(abs(q.y + .35), .13) * step(abs(q.x + some_x(s + 3.)), .5); c = mix(c, .5 + .4 * cos(6.283 * (h(floor(q.x * 22.) + s) + vec3(0., .3, .6))), shelf * .6); } }
          vec3 lamp = vec3(some_x(s + 1.) * .6, hi.y - .55, -1.3), to = q - lamp; float fall = 1.5 / (.35 + dot(to, to));
          vec3 warm = mix(vec3(1., .62, .30), vec3(1., .76, .5), h(s + 5.)); if (h(s + 8.) > .86) warm = vec3(.45, .65, 1.) * (.75 + .25 * gn(vec2(uLife * 7., s)));
          vec3 light = c * warm * fall;
          vec3 near = lamp - p; float along = dot(near, ray), off = length(near - ray * along); light += warm * smoothstep(.17, .13, off) * 5. * step(along, t);
          // Somebody at the window, who cannot keep still either.
          if (vSize.w > .5) { float bob = abs(sin(uBeat * 3.14159)) * uParty, sway = sin(uBeat * 3.14159) * uParty; vec2 w = (p + ray * (.55 / max(.2, -ray.z))).xy - vec2(some_x(s + 6.) * .35 + sway * .07, -half_.y - .34 + bob * .07);
            float d = min(length((w - vec2(sway * .03, 1.02)) * vec2(1., .84)) - .105, cap(w, vec2(0., .2), vec2(0., .7), .17));
            for (int i = 0; i < 2; i++) { float k = float(i) * 2. - 1.; vec2 e = vec2(k * .36, .62 + uParty * (.25 + .3 * k * sway)), a = vec2(k * .33, .36 + uParty * (.75 + .4 * k * sway)); d = min(d, min(cap(w, vec2(k * .15, .78), e, .055), cap(w, e, a, .045))); }
            light *= mix(1., .05, smoothstep(.012, -.012, d)); }
          // Curtains: gathered at the sides, thin enough for the lamp to come through.
          float open = mix(.42, .16, h(s + 2.)) * half_.x * 2., side = half_.x - abs(p.x), swag = open * (.8 + .5 * pow(clamp((half_.y - p.y) / vSize.y, 0., 1.), 2.) * -1. + .5);
          float folds = .5 + .5 * sin(abs(p.x) * 95. + 3. * gn(p.xy * vec2(7., 1.5) + s)); vec3 cloth = mix(vec3(.75, .68, .55), .5 + .35 * cos(6.283 * (h(s + 4.) + vec3(0., .33, .67))), .4);
          light = mix(light, cloth * warm * (.34 + .5 * folds), smoothstep(.01, -.01, side - swag) * .93);
          float on = vLit * (.92 + .08 * gn(vec2(uLife * 3., s)));
          vec3 col = light * on * 1.15 + c * vec3(.004, .006, .011);
          // The glass: a cold sky in it, and old panes that are not flat.
          float wave = gn(vWorld.xy * 5. + s), f = .04 + .96 * pow(1. - abs(ray.z), 5.);
          vec3 up = reflect(ray, normalize(vec3((wave - .5) * .05, (gn(vWorld.yx * 4.) - .5) * .05, 1.)));
          col += mix(vec3(.020, .030, .052), vec3(.006, .010, .022), clamp(up.y * 2., 0., 1.)) * (f * 3. + .25);
          float dirt = smoothstep(.0, .16, min(half_.x - abs(p.x), half_.y - abs(p.y)) + .05 * wave); col *= mix(.45, 1., dirt);
          gl_FragColor = vec4(col, 1.); }`.replace('float cap(', 'float some_x(float n){ return h(n) * 2. - 1.; }\n        float cap('),
    });
    const made = new THREE.Mesh(g, m);
    made.frustumCulled = false;
    return made;
  }
  /** A light goes on here. */
  wake(i: number, lit = 1): void { this.list[i]!.awake = lit; }
  update(dt: number): void {
    this.list.forEach((p, i) => { const v = this.lit.getX(i); if (Math.abs(v - p.awake) > 0.004) { this.lit.setX(i, v + (p.awake - v) * Math.min(1, dt * 9)); this.lit.needsUpdate = true; } });
  }
}

export const PLASTER = { ochre: [0.5, 0.31, 0.13], rose: [0.46, 0.23, 0.17], slate: [0.24, 0.32, 0.37], cream: [0.55, 0.47, 0.34], sage: [0.27, 0.33, 0.22], white: [0.6, 0.57, 0.5] } satisfies Record<string, Rgb>;
export const WOOD: Rgb = [0.13, 0.075, 0.04], STONE: Rgb = [0.27, 0.25, 0.225], IRON: Rgb = [0.05, 0.052, 0.056];

export type Lamp = { x: number; y: number; z: number; color: number; power: number; reach: number; /** Neon and bulbs keep the beat. */ beat?: number };
export type Town = { root: THREE.Group; panes: Panes; lamps: Lamp[]; /** The sails of the mill. */ sails: THREE.Object3D; quiet: THREE.Object3D[]; /** Smoke comes out here. */ chimneys: THREE.Vector3[] };

export const town = (strong: boolean, renderer: THREE.WebGLRenderer): Town => {
  const root = new THREE.Group(), kit = new Kit(), panes = new Panes(), chimneys: THREE.Vector3[] = [], quiet: THREE.Object3D[] = [];
  const surfaces: Record<string, THREE.Material> = {
    plaster: clad({ scan: 'smooth', size: 2, deep: 1.5, contrast: 1.3, own: 0.2, broken: true }),
    brick: clad({ scan: 'brick', size: 2.2, deep: 1.7, contrast: 0.95, own: 0.95 }),
    redbrick: clad({ scan: 'redbrick', size: 1, deep: 1.4, contrast: 1.1, own: 0.9 }),
    rubble: clad({ scan: 'rubble', size: 2.1, deep: 1.7, contrast: 0.72, own: 0.9, rain: 0.9 }),
    wood: clad({ scan: 'boards', size: 1.8, deep: 1.5, contrast: 1.35, own: 0.45, rain: 0.35 }),
    paint: clad({ scan: 'boards', size: 1.2, deep: 0.8, rough: 0.62, contrast: 0.6, own: 0, rain: 0.35 }),
    stone: clad({ scan: 'smooth', size: 1.3, deep: 2.4, contrast: 1.9, own: 0.35, rain: 0.85 }),
    dressed: clad({ scan: 'smooth', size: 1.1, deep: 2.2, contrast: 2.4, own: 0.5, rain: 0.9 }),
    iron: clad({ scan: 'iron', size: 0.6, deep: 0.9, rough: 0.95, contrast: 0.8, own: 0.1, metal: 0.6, rain: 0.3 }),
    brass: clad({ scan: 'iron', size: 0.4, deep: 0.5, rough: 0.7, contrast: 0.6, own: 0, metal: 1, rain: 0 }),
    sheet: clad({ scan: 'sheet', size: 2.7, deep: 1.6, rough: 0.9, contrast: 1.2, own: 0.3, metal: 0.35, rain: 0.5 }),
    limb: clad({ scan: 'limb', size: 0.9, deep: 1.8, contrast: 1.2, own: 0.6, rain: 0.4 }),
  };

  // ---- Houses ----
  const tiles: { at: THREE.Matrix4; color: THREE.Color }[] = [], lamps: Lamp[] = [], wall: Record<'lantern' | 'barrel' | 'pot' | 'bench' | 'bush' | 'flower', Spot[]> = { lantern: [], barrel: [], pot: [], bench: [], bush: [], flower: [] };
  type Hole = [number, number, number, number];
  const windowAt = (x: number, y: number, z: number, w: number, h: number, o: { lit?: number; shutters?: Rgb; box?: boolean; who?: boolean; cross?: boolean; frame?: Rgb } = {}): Hole => {
    const f = o.frame ?? [0.5, 0.47, 0.4], q = z - 0.15, cx = x + w / 2, cy = y + h / 2;
    panes.add(cx, cy, q - 0.02, w, h, o.lit ?? 0, o.who);
    for (const s of [0, 1]) { kit.box('paint', x + (s ? w - 0.03 : 0.03), cy, q, 0.06, h, 0.07, f); kit.box('paint', cx, y + (s ? h - 0.03 : 0.03), q, w, 0.06, 0.07, f); }
    if (o.cross !== false) { kit.box('paint', cx, cy, q, 0.05, h, 0.06, f); for (const k of h > 1.2 ? [0.36, 0.68] : [0.5]) kit.box('paint', cx, y + h * k, q, w, 0.032, 0.045, f); }
    kit.box('stone', cx, y - 0.05, z + 0.03, w + 0.24, 0.09, 0.3, STONE, { rx: 0.05, b: 0.016 });
    kit.box('stone', cx, y + h + 0.07, z + 0.005, w + 0.2, 0.15, 0.08, STONE, { b: 0.014 });
    if (o.shutters) for (const s of [-1, 1]) {
      const ajar = 0.1 + Math.random() * 0.22, sx = cx + s * (w / 2 + (w / 4) * Math.cos(ajar) + 0.02), sz = z + 0.05 + (w / 4) * Math.sin(ajar);
      const turn = -s * ajar;
      for (const e of [-1, 1]) { kit.box('paint', sx + e * (w / 4 - 0.03) * Math.cos(turn), cy, sz - e * (w / 4 - 0.03) * Math.sin(turn), 0.055, h + 0.04, 0.036, o.shutters, { ry: turn, b: 0.006 }); kit.box('paint', sx, cy + e * (h / 2 - 0.01), sz, w / 2 - 0.03, 0.06, 0.036, o.shutters, { ry: turn, b: 0.006 }); }
      for (let k = 0.09; k < h - 0.05; k += 0.062) kit.box('paint', sx, y + k, sz, w / 2 - 0.09, 0.054, 0.011, o.shutters, { ry: turn, rx: 0.62, b: 0.003 });
    }
    if (o.box) {
      kit.box('wood', cx, y - 0.0, z + 0.17, w * 0.94, 0.17, 0.18, [0.22, 0.12, 0.06]);
      for (let k = 0; k < 5; k++) wall.flower.push({ x: cx + (k - 2) * w * 0.19, y: y + 0.08, z: z + 0.18 + some(0.02), s: 1.15 + Math.random() * 0.5, lean: 0.25 });
    }
    return [x, y, w, h];
  };
  const doorAt = (x: number, z: number, w: number, h: number, color: Rgb): Hole => {
    const q = z - 0.13, cx = x + w / 2;
    for (let k = 0; k < 5; k++) kit.box('paint', x + (w / 5) * (k + 0.5), h / 2 + 0.12, q, w / 5 - 0.006, h - 0.02, 0.05, color, { b: 0.009 });
    for (const k of [0.2, 0.52, 0.86]) kit.box('iron', cx - 0.06, 0.12 + h * k, q + 0.032, w * 0.8, 0.05, 0.012, IRON, { b: 0.004 });
    kit.turned('brass', x + w - 0.13, 1.08, q + 0.03, [[0, 0], [0.03, 0.004], [0.034, 0.03], [0.012, 0.05], [0, 0.052]], [0.6, 0.42, 0.14]);
    for (const s of [-1, 1]) kit.box('stone', cx + s * (w / 2 + 0.08), h / 2 + 0.12, z + 0.02, 0.18, h, 0.12, STONE);
    kit.box('stone', cx, h + 0.22, z + 0.03, w + 0.42, 0.2, 0.15, STONE);
    kit.box('stone', cx, 0.16, z + 0.2, w + 0.34, 0.1, 0.52, STONE, { b: 0.02 });
    return [x, 0.12, w, h];
  };
  /** A pitched roof, laid tile by tile, that looks to the street. */
  const roof = (x: number, z: number, w: number, y: number, rise: number, deep: number, tint: Rgb, tin = false): void => {
    const run = deep / 2 + 0.38, slope = Math.hypot(run, rise), a = Math.atan2(rise, run), tw = 0.215, th = 0.3;
    kit.box('wood', x + w / 2, y + rise / 2 - 0.05, z + 0.38 - run / 2, w + 0.3, 0.05, slope, WOOD, { rx: a });
    kit.box('wood', x + w / 2, y + rise / 2 - 0.05, z + 0.38 - run * 1.5, w + 0.3, 0.05, slope, WOOD, { rx: -a });
    // The boards that close it at both ends.
    for (const s of [0, 1]) for (const q of [-1, 1]) kit.box('wood', x + (s ? w + 0.13 : -0.13), y + rise / 2 - 0.02, z + 0.38 - run * (q > 0 ? 0.5 : 1.5), 0.045, 0.2, slope, WOOD, { rx: a * q, b: 0.01 });
    if (tin) { kit.box('sheet', x + w / 2, y + rise / 2 + 0.03, z + 0.38 - run / 2, w + 0.44, 0.03, slope + 0.1, tint, { rx: a }); return; }
    const cols = Math.round((w + 0.34) / tw), rows = Math.ceil(slope / (th * 0.78));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const u = (r * th * 0.78 + 0.1) / slope;
      if (u > 1) continue;
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(a + 0.06 + some(0.02), some(0.035), some(0.02)));
      m.setPosition(x - 0.17 + (c + 0.5) * tw + some(0.006), y - 0.02 + rise * u + 0.012 + some(0.004), z + 0.38 - run * u);
      const shade = 0.72 + Math.random() * 0.45, moss = Math.max(0, noise(c * 0.35 + x, r * 0.35, 3)) * 0.75;
      tiles.push({ at: m.premultiply(kit.place), color: new THREE.Color(tint[0] * shade * (1 - moss * 0.7), tint[1] * shade * (1 - moss * 0.15), tint[2] * shade * (1 - moss * 0.4)) });
    }
    for (let c = 0; c < (w + 0.3) / 0.33; c++) kit.bar('stone', [x - 0.15 + c * 0.33, y + rise + 0.015 + some(0.006), z + 0.38 - run], [x + 0.2 + c * 0.33, y + rise + 0.03, z + 0.38 - run], 0.1, [tint[0] * 0.42, tint[1] * 0.26, tint[2] * 0.2], 0.09);
    // Eaves, rafters, a gutter and its pipe.
    for (let k = 0; k < w / 0.55; k++) kit.box('wood', x + 0.2 + k * 0.55, y - 0.1, z + 0.17, 0.07, 0.1, 0.42, WOOD, { rx: a });
    const gutter = new THREE.CylinderGeometry(0.075, 0.075, w + 0.3, 12, 1, true, 0, Math.PI);
    kit.shape('iron', gutter, [0.09, 0.075, 0.06], new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.PI / 2, 0, Math.PI / 2)).setPosition(x + w / 2, y - 0.09, z + 0.44));
    kit.bar('iron', [x + w - 0.14, y - 0.13, z + 0.42], [x + w - 0.14, y - 0.42, z + 0.08], 0.042, [0.09, 0.075, 0.06]);
    kit.bar('iron', [x + w - 0.14, y - 0.42, z + 0.08], [x + w - 0.14, 0.25, z + 0.08], 0.042, [0.09, 0.075, 0.06]);
    kit.bar('iron', [x + w - 0.14, 0.27, z + 0.08], [x + w - 0.14, 0.14, z + 0.24], 0.042, [0.09, 0.075, 0.06]);
    for (let k = 1; k < y - 0.6; k += 1.4) kit.box('iron', x + w - 0.14, k, z + 0.05, 0.13, 0.03, 0.1, IRON);
  };
  const chimney = (x: number, y: number, z: number, h: number): void => {
    kit.box('redbrick', x, y + h / 2, z, 0.78, h, 0.54, [0.5, 0.36, 0.3], { b: 0.012 }); kit.box('redbrick', x, y + h - 0.12, z, 0.86, 0.12, 0.62, [0.5, 0.36, 0.3], { b: 0.01 });
    kit.box('stone', x, y + h + 0.03, z, 0.92, 0.09, 0.68, STONE);
    for (const s of [-1, 1]) kit.turned('stone', x + s * 0.2, y + h + 0.07, z, [[0.1, 0], [0.12, 0.03], [0.095, 0.08], [0.085, 0.36], [0.11, 0.39], [0.105, 0.42], [0.08, 0.42], [0.075, 0.2]], [0.36, 0.17, 0.1], 14);
    chimneys.push(new THREE.Vector3(x, y + h + 0.5, z));
  };
  const house = (x: number, z: number, w: number, h: number, o: { color: Rgb; holes: Hole[]; rise: number; deep?: number; tint?: Rgb; skin?: string }): void => {
    const deep = o.deep ?? 6, skin = o.skin ?? 'plaster';
    kit.wall(skin, x, 0, z, w, h, o.holes, o.color);
    // The sides, up to the ridge.
    for (const s of [0, 1]) {
      const sx = x + s * w, n: Rgb = [s ? 1 : -1, 0, 0], p = [[sx, 0, z], [sx, 0, z - deep], [sx, h, z - deep], [sx, h + o.rise * (deep / (deep + 0.76)), z - deep / 2], [sx, h, z]].flat();
      kit.add(skin, p, Array.from({ length: 5 }, () => n).flat(), s ? [0, 1, 2, 0, 2, 3, 0, 3, 4] : [0, 2, 1, 0, 3, 2, 0, 4, 3], o.color);
    }
    // A plinth of rough stones.
    const foot = o.holes.filter((q) => q[1] < 0.72).map((q): Hole => [q[0] - 0.17, 0, q[2] + 0.34, 0.7]); kit.wall('rubble', x - 0.05, 0, z + 0.07, w + 0.1, 0.7, foot, [0.36, 0.33, 0.3], 0.1);
    for (let k = 0; k < Math.round(w / 0.62); k++) { const l = w / Math.round(w / 0.62), mid = x + (k + 0.5) * l; if (!foot.some((q) => mid > q[0] - l / 2 && mid < q[0] + q[2] + l / 2)) kit.box('stone', mid, 0.73, z + 0.05, l - 0.008, 0.075, 0.17, STONE, { b: 0.016, rx: 0.1 }); }
    roof(x, z, w, h, o.rise, deep, o.tint ?? [1, 0.92, 0.86]);
  };
  const timber = (x: number, y: number, z: number, w: number, h: number, posts: number[]): void => {
    for (const p of [0, ...posts, w]) kit.box('wood', x + Math.min(w - 0.08, Math.max(0.08, p)), y + h / 2, z + 0.03, 0.16, h, 0.1, WOOD, { rz: some(0.006), b: 0.02 });
    for (const q of [0.08, h - 0.08]) kit.box('wood', x + w / 2, y + q, z + 0.035, w, 0.17, 0.11, WOOD, { b: 0.02 });
  };
  const brace = (a: [number, number], b: [number, number], z: number): void => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); kit.box('wood', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z + 0.022, l, 0.13, 0.08, WOOD, { rz: Math.atan2(b[1] - a[1], b[0] - a[0]), b: 0.018 }); };
  const lantern = (x: number, y: number, z: number): void => {
    wall.lantern.push({ x, y: y - 0.42, z: z - 0.25, s: 0.62, ry: 0 }); glows.push([x, y, z + 0.13, 0.03]); lamps.push({ x, y, z: z + 0.32, color: 0xffa050, power: 4, reach: 6.5 });
  };
  const glows: [number, number, number, number][] = [];

  const blue: Rgb = [0.05, 0.14, 0.2], green: Rgb = [0.06, 0.16, 0.09], red: Rgb = [0.27, 0.035, 0.03];
  // Grandma's cottage.
  { const z = -4.9, x = -10.7; house(x, z, 6.2, 2.72, { color: PLASTER.white, rise: 2.7, deep: 5, tint: [0.62, 0.66, 0.55], holes: [windowAt(x + 0.95, 1.02, z, 1.05, 1.02, { lit: 0.85, shutters: green, box: true }), doorAt(x + 2.75, z, 0.94, 2.02, [0.1, 0.2, 0.22]), windowAt(x + 4.4, 1.02, z, 1.05, 1.02, { lit: 0, shutters: green, box: true, who: true })] });
    chimney(x + 1.3, 4.2, z - 1.7, 1.5); lantern(x + 2.45, 2.05, z + 0.26); }
  // The baker's, timber-framed.
  { const z = -7.2, x = -4.0; house(x, z, 5.5, 5.3, { color: PLASTER.cream, rise: 2.7, holes: [
      windowAt(x + 0.55, 0.95, z, 1.9, 1.35, { lit: 0.12, frame: [0.16, 0.05, 0.03] }), doorAt(x + 3.0, z, 0.98, 2.1, red), windowAt(x + 4.35, 1.1, z, 0.72, 1.1, { lit: 0, shutters: red }),
      windowAt(x + 0.6, 3.35, z, 0.95, 1.25, { lit: 0.9, box: true }), windowAt(x + 2.27, 3.35, z, 0.95, 1.25, { lit: 0, who: true, box: true }), windowAt(x + 3.95, 3.35, z, 0.95, 1.25, { lit: 0, box: true })] });
    timber(x, 2.75, z, 5.5, 2.5, [1.9, 3.6]); brace([x + 0.15, 2.95], [x + 0.55, 5.05], z); brace([x + 5.35, 2.95], [x + 4.95, 5.05], z);
    chimney(x + 4.4, 6.9, z - 2, 1.4); lantern(x + 2.68, 2.2, z + 0.26);
    // Its sign: a pretzel.
    kit.bar('iron', [x + 2.6, 2.95, z], [x + 2.6, 3.0, z + 0.95], 0.016, IRON);
    const P = new THREE.CatmullRomCurve3([[0.1, -0.16], [0.3, 0.02], [0.2, 0.2], [0.02, 0.1], [-0.1, -0.08], [-0.17, -0.2], [0, -0.225], [0.17, -0.2], [0.1, -0.08], [-0.02, 0.1], [-0.2, 0.2], [-0.3, 0.02], [-0.1, -0.16]].map(([a, b]) => new THREE.Vector3(0, b, a)));
    kit.shape('paint', new THREE.TubeGeometry(P, 60, 0.036, 8), [0.42, 0.2, 0.05], new THREE.Matrix4().makeRotationY(0.5).setPosition(x + 2.6, 2.66, z + 0.62)); kit.bar('iron', [x + 2.6, 2.9, z + 0.62], [x + 2.6, 2.98, z + 0.62], 0.006, IRON); }
  // A narrow one between them.
  { const z = -7.6, x = 1.62; house(x, z, 3.5, 6.3, { color: PLASTER.slate, rise: 2.4, holes: [doorAt(x + 0.4, z, 0.92, 2.08, [0.3, 0.17, 0.05]), windowAt(x + 1.95, 1.0, z, 0.95, 1.3, { lit: 0.55, frame: [0.55, 0.53, 0.46] }),
      windowAt(x + 0.45, 3.0, z, 0.85, 1.2, { lit: 0, shutters: [0.42, 0.4, 0.34] }), windowAt(x + 2.2, 3.0, z, 0.85, 1.2, { lit: 0, shutters: [0.42, 0.4, 0.34], who: true }), windowAt(x + 0.45, 4.8, z, 0.85, 1.0, { lit: 0.8 }), windowAt(x + 2.2, 4.8, z, 0.85, 1.0, { lit: 0 })] }); }
  // The bathroom shop: its window is a room of its own.
  { const z = -7.2, x = 5.3; house(x, z, 6.0, 5.1, { color: PLASTER.sage, rise: 2.5, holes: [[x + 0.45, 0.62, 4.15, 2.05], doorAt(x + 4.88, z, 0.9, 2.05, blue),
      windowAt(x + 0.8, 3.4, z, 0.95, 1.15, { lit: 0, shutters: blue, box: true }), windowAt(x + 2.55, 3.4, z, 0.95, 1.15, { lit: 0.75, shutters: blue }), windowAt(x + 4.3, 3.4, z, 0.95, 1.15, { lit: 0, shutters: blue, box: true, who: true })] });
    chimney(x + 0.9, 6.8, z - 1.9, 1.3);
    const a = x + 0.45, b = a + 4.15, back = z - 1.75;
    kit.wall('tilewall', a - 0.3, 0.55, back, 4.75, 2.3, [], [0.62, 0.66, 0.62]);
    for (const s of [0, 1]) kit.add('tilewall', [s ? b : a, 0.55, z - 0.24, s ? b : a, 0.55, back, s ? b : a, 2.85, back, s ? b : a, 2.85, z - 0.24], Array.from({ length: 4 }, () => [s ? -1 : 1, 0, 0]).flat(), s ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3], [0.55, 0.62, 0.6]);
    kit.box('paint', (a + b) / 2, 0.58, (z + back) / 2, 4.3, 0.08, 1.8, [0.34, 0.3, 0.25]); kit.box('paint', (a + b) / 2, 2.76, (z + back) / 2, 4.3, 0.06, 1.8, [0.4, 0.38, 0.34]);
    for (const s of [0, 1]) kit.box('paint', s ? b - 0.03 : a + 0.03, 1.65, z - 0.05, 0.08, 2.05, 0.1, blue);
    for (const y of [0.65, 2.64]) kit.box('paint', (a + b) / 2, y, z - 0.05, 4.15, 0.08, 0.1, blue);
    kit.box('stone', (a + b) / 2, 0.56, z + 0.05, 4.4, 0.1, 0.32, STONE);
    // An awning with stripes.
    for (let k = 0; k < 12; k++) kit.box('paint', a + (k + 0.5) * (4.15 / 12), 2.92, z + 0.42, 4.15 / 12 + 0.002, 0.018, 0.98, k % 2 ? [0.55, 0.5, 0.42] : blue, { rx: 0.42, b: 0.002 });
    for (let k = 0; k < 12; k++) kit.box('paint', a + (k + 0.5) * (4.15 / 12), 2.64, z + 0.875, 4.15 / 12 + 0.002, 0.17, 0.012, k % 2 ? [0.55, 0.5, 0.42] : blue, { b: 0.002 }); }
  // An alley, shut at the back.
  kit.wall('plaster', 11.3, 0, -13, 1.9, 5, [], PLASTER.ochre);
  // The house with something to steal.
  { const z = -7.2, x = 13.0; house(x, z, 6.5, 5.6, { color: PLASTER.rose, rise: 2.9, holes: [windowAt(x + 0.75, 0.95, z, 1.05, 1.5, { lit: 0 }), doorAt(x + 2.72, z, 1.06, 2.2, [0.05, 0.09, 0.07]), windowAt(x + 4.7, 0.95, z, 1.05, 1.5, { lit: 0.0, who: true }),
      windowAt(x + 0.75, 3.5, z, 1.05, 1.35, { lit: 0.35, cross: false }), windowAt(x + 2.72, 3.5, z, 1.05, 1.35, { lit: 0, who: true }), windowAt(x + 4.7, 3.5, z, 1.05, 1.35, { lit: 0 })] });
    for (const sx of [x, x + 6.5]) for (let k = 0; k < 13; k++) kit.box('stone', sx + (sx > x ? -0.13 : 0.13), 0.7 + k * 0.38, z + 0.02, k % 2 ? 0.42 : 0.3, 0.36, 0.1, [0.42, 0.38, 0.31], { b: 0.02 });
    kit.box('stone', x + 3.25, 2.98, z + 0.03, 6.5, 0.16, 0.14, [0.42, 0.38, 0.31]); chimney(x + 5.3, 7.4, z - 2, 1.4); lantern(x + 2.4, 2.3, z + 0.26);
    // The ladder somebody has left.
    const foot = new THREE.Vector3(x + 1.25, 0.12, z + 1.35), top = new THREE.Vector3(x + 1.25, 3.95, z + 0.06);
    for (const s of [-1, 1]) kit.bar('wood', [foot.x + s * 0.2, foot.y, foot.z], [top.x + s * 0.17, top.y, top.z], 0.026, [0.42, 0.27, 0.13]);
    for (let k = 0.5; k < 13; k++) { const p = foot.clone().lerp(top, k / 13); kit.bar('wood', [p.x - 0.19, p.y, p.z], [p.x + 0.19, p.y, p.z], 0.016, [0.45, 0.3, 0.15]); } }
  { const z = -7.0, x = 19.8; house(x, z, 6.4, 4.7, { color: PLASTER.ochre, rise: 2.6, holes: [windowAt(x + 0.8, 1, z, 1, 1.3, { lit: 0.7, shutters: green }), doorAt(x + 2.7, z, 0.95, 2.05, green), windowAt(x + 4.6, 1, z, 1, 1.3, { lit: 0, shutters: green }), windowAt(x + 0.8, 3.1, z, 1, 1.1, { lit: 0, box: true, who: true }), windowAt(x + 4.6, 3.1, z, 1, 1.1, { lit: 0.6, box: true })] }); }
  // Behind them: more roofs, and the church with its clock.
  for (const [x, z, w, h, c] of [[-9, -15, 6, 3.6, PLASTER.ochre], [-2.6, -17, 5, 5.4, PLASTER.rose], [9.4, -16.5, 6.5, 6, PLASTER.cream], [18, -17, 7, 5.6, PLASTER.slate]] as [number, number, number, number, Rgb][])
    house(x, z, w, h, { color: c, rise: 2.8, holes: [windowAt(x + w * 0.2, h - 1.6, z, 0.9, 1.1, { lit: Math.random() < 0.5 ? 0.8 : 0 }), windowAt(x + w * 0.64, h - 1.6, z, 0.9, 1.1, { lit: Math.random() < 0.4 ? 0.7 : 0 })] });
  { const x = 4.4, z = -25, w = 3.9; kit.wall('plaster', x, 0, z, w, 13.2, [[x + 1.35, 8.2, 1.2, 1.9]], PLASTER.white); for (const s of [0, 1]) kit.box('plaster', x + s * w, 6.6, z - 2, 0.3, 13.2, 4, PLASTER.white);
    for (const y of [7.4, 13.2]) kit.box('stone', x + w / 2, y, z + 0.02, w + 0.5, 0.28, 0.4, STONE);
    kit.turned('paint', x + w / 2, 13.2, z - 1.9, [[2.7, 0], [2.4, 0.5], [2.35, 1.1], [1.7, 1.8], [0.8, 2.3], [0.62, 2.9], [0.66, 3.4], [0.3, 3.9], [0.05, 6.2]], [0.1, 0.17, 0.14], 8);
    kit.turned('brass', x + w / 2, 19.4, z - 1.9, [[0, 0], [0.13, 0.06], [0.16, 0.16], [0.13, 0.26], [0, 0.32]], [0.6, 0.42, 0.14]); }

  quarter({ kit, root, roof, house, windowAt, doorAt, timber, brace, chimney, lantern, panes, lamps, glows, barrel: wall.barrel, bush: wall.bush });

  // ---- The street ----
  // A kerb and the pavement behind it.
  for (let x = FIELD + 0.9; x < 45; x += 0.92) if (x < 26.1 || x > 30.4) kit.box('stone', x + 0.45, 0.055, -5.15, 0.905, 0.15, 0.2, [0.3, 0.285, 0.265], { b: 0.022 });
  for (let x = FIELD + 0.9; x < 45; x += 0.62) if (x < 26.1 || x > 30.4) for (let k = 0; k < 4; k++) if (!(x < -4.4 && k > -1)) kit.box('stone', x + 0.31 + (k % 2) * 0.2, 0.052 + some(0.004), -5.52 - k * 0.55, 0.608, 0.13, 0.54, [0.2, 0.19, 0.18], { b: 0.012 });
  // The plinth of the monument, with steps.
  for (const [w, y, h] of [[2.9, 0.1, 0.22], [2.3, 0.31, 0.22]] as const) kit.box('dressed', 0.2, y, -2.75, w, h, w * 0.86, STONE, { b: 0.03 });
  kit.box('dressed', 0.2, 0.86, -2.75, 1.34, 0.9, 1.12, [0.33, 0.31, 0.28], { b: 0.025 }); kit.box('dressed', 0.2, 0.47, -2.75, 1.56, 0.14, 1.34, STONE, { b: 0.04 }); kit.box('dressed', 0.2, 1.36, -2.75, 1.6, 0.14, 1.36, STONE, { b: 0.04 });
  kit.box('brass', 0.2, 0.88, -2.178, 0.72, 0.4, 0.03, [0.34, 0.23, 0.09]);
  for (let k = 0; k < 4; k++) kit.box('brass', 0.2, 1.0 - k * 0.075, -2.16, 0.52 - (k === 3 ? 0.26 : 0), 0.022, 0.01, [0.6, 0.44, 0.18], { b: 0.002 });
  for (const [a, b] of [[-1, 1], [1, 1]] as const) { const px = 0.2 + a * 1.75, pz = -2.75 + b * 1.45; kit.turned('iron', px, 0, pz, [[0.11, 0], [0.1, 0.08], [0.055, 0.14], [0.048, 0.62], [0.075, 0.67], [0.07, 0.74], [0, 0.79]], IRON, 14); }
  { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const u = i / 8; return new THREE.Vector3(-1.55 + u * 3.5, 0.62 - 0.24 * Math.sin(Math.PI * u), -1.3); })), 40, 0.017, 6); kit.shape('iron', g, IRON); }
  // A bench, a barrel, flower tubs, a post box, a drain.
  wall.bench.push({ x: -2.6, z: -4.35, ry: 0, s: 1.12 }, { x: 23.4, z: -5.6, ry: 0, s: 1.12 }, { x: 31.0, z: -4.0, ry: 0.5, s: 1.12 });
  for (const [x, z] of [[4.9, -6.7], [12.75, -5.75], [-4.3, -6.6], [30.9, -6.7], [37.35, -6.8], [44.2, -6.4]] as const) { wall.pot.push({ x, y: 0.1, z, s: 2.3 }); wall.bush.push({ x, y: 0.5, z, s: 0.42 + Math.random() * 0.12 }); for (let k = 0; k < 3; k++) wall.flower.push({ x: x + Math.cos(k * 2.1) * 0.14, y: 0.54, z: z + 0.05 + Math.sin(k * 2.1) * 0.14, s: 1.3, lean: 0.3 }); }
  for (const [x, z, y] of [[2.05, -6.95, 0.1], [2.75, -6.85, 0.1], [26.0, -6.2, 0.1], [43.6, -6.7, 0.1], [43.0, -6.85, 0.1], [43.3, -6.8, 0.94]] as const) wall.barrel.push({ x, y, z, s: 0.92 });
  { const x = 12.0, z = -4.95; kit.turned('paint', x, 0.1, z, [[0.2, 0], [0.21, 0.08], [0.17, 0.1], [0.17, 1.12], [0.21, 1.15], [0.215, 1.21], [0.18, 1.29], [0.08, 1.36], [0, 1.37]], red, 26); kit.box('iron', x, 1.08, z + 0.165, 0.2, 0.026, 0.03, [0.01, 0.01, 0.01]); }
  { const g = new THREE.CylinderGeometry(0.34, 0.34, 0.03, 28); kit.shape('iron', g, IRON, new THREE.Matrix4().makeTranslation(3.4, 0.006, 0.4)); for (let k = -3; k <= 3; k++) kit.box('iron', 3.4 + k * 0.085, 0.024, 0.4, 0.03, 0.012, 2 * Math.sqrt(0.09 - (k * 0.085) ** 2), IRON); }
  // Bunting left from some summer feast, on wires across the square.
  const flags: [THREE.Vector3, number][] = [];
  for (const [a, b, sag] of [[[-4.6, 5.0, -6.9], [1.6, 5.7, -7.3], 0.7], [[1.7, 5.7, -7.3], [11.2, 4.9, -6.8], 1.1], [[11.4, 4.8, -6.8], [19.4, 5.3, -6.9], 0.9], [[19.6, 5.2, -6.9], [30.6, 5.6, -6.9], 1.2]] as [Rgb, Rgb, number][]) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), at = (u: number): THREE.Vector3 => A.clone().lerp(B, u).add(new THREE.Vector3(0, -sag * 4 * u * (1 - u), 0.55));
    kit.shape('iron', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 14 }, (_, i) => at(i / 13))), 50, 0.006, 4), IRON);
    const n = Math.round(A.distanceTo(B) / 0.34);
    for (let k = 1; k < n; k++) flags.push([at(k / n), k]);
  }

  // ---- The field ----
  for (let x = -27; x < FIELD - 0.2; x += 2.1) { kit.box('wood', x, 0.6, -5.6 + some(0.08), 0.13, 1.25, 0.13, [0.24, 0.16, 0.1], { ry: some(0.4), rz: some(0.07), b: 0.025 }); for (const y of [0.45, 0.95]) kit.box('wood', x + 1.05, y + some(0.03), -5.52, 2.2, 0.11, 0.045, [0.26, 0.17, 0.1], { rz: some(0.03) }); }
  { const x = -25, z = -13, w = 8; kit.wall('wood', x, 0, z, w, 3.2, [[x + 2.8, 0, 2.4, 2.7]], [0.3, 0.09, 0.055]); kit.add('wood', [x + w, 0, z, x + w, 0, z - 7, x + w, 3.2, z - 7, x + w, 5.6, z - 3.5, x + w, 3.2, z], Array.from({ length: 5 }, () => [1, 0, 0]).flat(), [0, 1, 2, 0, 2, 3, 0, 3, 4], [0.3, 0.09, 0.055]); roof(x, z, w, 3.2, 2.5, 7, [0.3, 0.29, 0.28], true); kit.box('wood', x + 4, 1.35, z - 0.2, 2.4, 2.7, 0.08, [0.2, 0.06, 0.04]); for (const s of [-1, 1]) kit.box('wood', x + 4, 1.35, z - 0.14, 3.4, 0.14, 0.05, [0.5, 0.46, 0.4], { rz: s * 0.84 }); }
  { const g = new THREE.CylinderGeometry(0.62, 0.62, 1.1, 36, 1); kit.shape('hay', g, [0.4, 0.27, 0.09], new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, 0.5, Math.PI / 2)).setPosition(-20.6, 0.6, -3.4)); }

  surfaces.tilewall = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16 });
  (surfaces.tilewall as THREE.MeshStandardMaterial).onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <color_fragment>', `#include <color_fragment>
      vec2 q = vec2(vAt.x + vAt.z, vAt.y) / .15, e = abs(fract(q) - .5); float joint = smoothstep(.46, .485, max(e.x, e.y)); vec2 id = floor(q);
      diffuseColor.rgb *= mix(.9 + .16 * fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5), .5, joint); if (mod(id.y, 7.) == 3.) diffuseColor.rgb *= vec3(.25, .55, .6);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .9, joint);');
  };
  surfaces.hay = solid({ grain: [90, 90, 90], bump: 0.01, roughness: 0.95, contrast: 0.9 });
  kit.finish(root, surfaces, ['tilewall']);

  // Tiles. Each wears a tile that was cut out of the scan of a roof, and no two neighbours wear the same.
  { const g = new THREE.CylinderGeometry(0.122, 0.146, 0.33, 9, 2, true, -1.3, 2.6); g.rotateX(-Math.PI / 2); g.translate(0, -0.078, 0); g.computeVertexNormals();
    const p = g.getAttribute('position'), uv = g.getAttribute('uv'); for (let k = 0; k < p.count; k++) uv.setXY(k, p.getX(k) / 0.292 + 0.5, p.getZ(k) / 0.33 + 0.5);
    const m = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), cells = new Map<number, typeof tiles>();
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tCol: { value: scans.roof!.d }, tRel: { value: scans.roof!.n }, tCloud: { value: cloudy } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aRect; varying vec2 vPic, vOwn; varying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = uv; vPic = aRect.xy + uv * aRect.zw; vAt = instanceMatrix[3].xyz + position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vPic, vOwn; varying vec3 vAt; uniform sampler2D tCol, tRel, tCloud;${bend}\nvec3 gRel; float gMoss;`)
        .replace('#include <color_fragment>', `#include <color_fragment>\ngRel = texture2D(tRel, vPic).xyz; vec4 c0 = texture2D(tCloud, vAt.xz * .09), c1 = texture2D(tCloud, vAt.xz * .7); vec3 clay = texture2D(tCol, vPic).rgb;
          gMoss = smoothstep(.56, .80, c0.g * .6 + c1.b * .45 + .10 * smoothstep(.35, .0, abs(vOwn.y - .95)));
          clay = mix(clay, vec3(dot(clay, vec3(.33))) * vec3(.95, .93, .86), .25 + .4 * c0.b); diffuseColor.rgb *= mix(clay * .82, vec3(.050, .062, .022) * (.5 + c1.a), gMoss * .85) * mix(.35, 1., smoothstep(-.02, .2, vOwn.y));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(gRel.z * .62, .16, 1.), .95, gMoss);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = leaned(normal, (gRel.xy * 2. - 1.) * vec2(.35, -.8) + (vec2(texture2D(tCloud, vAt.xz * 5.).ab) - .5) * gMoss, dFdx(vPic), dFdy(vPic), -vViewPosition);');
    };
    for (const t of tiles) { const k = Math.floor(t.at.elements[12]! / 13) * 2 + (t.at.elements[14]! < -12 ? 1 : 0); cells.set(k, [...(cells.get(k) ?? []), t]); }
    for (const list of cells.values()) { const own = g.clone(), all = new THREE.InstancedMesh(own, m, list.length), rect = new Float32Array(list.length * 4);
      list.forEach((t, i) => { all.setMatrixAt(i, t.at); all.setColorAt(i, t.color); const [a, b, c, d] = (tilesOf as number[][])[Math.floor(Math.random() * tilesOf.length)]! as [number, number, number, number]; rect.set([a, 1 - b, c, -d], i * 4); });
      own.setAttribute('aRect', new THREE.InstancedBufferAttribute(rect, 4)); all.computeBoundingSphere(); all.receiveShadow = true; all.castShadow = false; root.add(all); } }

  // Flags, that hang and turn in the air.
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.11, 0, 0, 0.11, 0, 0, 0, -0.27, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 2, 1]);
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), all = new THREE.InstancedMesh(g, m, flags.length), tones = [0x8c1f18, 0xb08a3a, 0x1d4a5c, 0xa79a80, 0x355a2c];
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, air, party); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uLife, uBeat, uParty;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float w = instanceMatrix[3].x, a = (.35 * sin(uLife * 1.6 + w * 1.3) + .2 * sin(uLife * 3.1 + w * 4.)) * (1. - uParty * .5) + uParty * .8 * sin(uBeat * 6.2832 + w * 2.); transformed.z += -position.y * sin(a); transformed.y *= cos(a); }'); };
    flags.forEach(([p, k], i) => { all.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)); all.setColorAt(i, new THREE.Color(tones[k % 5]!)); });
    all.castShadow = false; all.receiveShadow = true; root.add(all); }

  // Lights that are only bright.
  { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5.4, 2.3), fog: false }), all = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 10), m, glows.length); glows.forEach(([x, y, z, r], i) => all.setMatrixAt(i, new THREE.Matrix4().makeScale(r, r * 1.3, r).setPosition(x, y, z))); root.add(all); }
  // The clock of the church: late.
  { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; g.translate(128, 128); g.fillStyle = '#ffe9b8'; g.beginPath(); g.arc(0, 0, 122, 0, 7); g.fill(); g.fillStyle = g.strokeStyle = '#1a120a'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 119, 0, 7); g.stroke();
    for (let k = 0; k < 12; k++) { g.save(); g.rotate((k / 12) * Math.PI * 2); g.fillRect(-4, -108, 8, k % 3 ? 16 : 28); g.restore(); }
    for (const [a, l, w] of [[(3 + 4 / 60) / 12, 62, 10], [4 / 60, 92, 6]] as const) { g.save(); g.rotate(a * Math.PI * 2); g.fillRect(-w / 2, -l, w, l + 12); g.restore(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const face = new THREE.Mesh(new THREE.CircleGeometry(1.15, 40), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.5, 1.25, 0.85), fog: false })); face.position.set(6.35, 11.6, -24.96); root.add(face); }

  root.add(panes.build());

  // ---- What grows ----
  { const list = (name: 'lantern' | 'barrel' | 'pot' | 'bench'): void => { crowd(root, prop(name), look({ scan: name, metal: name === 'lantern' ? 0.6 : 0, deep: 1.2 }), wall[name]); };
    list('lantern'); list('barrel'); list('pot'); list('bench'); }
  for (const [x, z, s] of [[-11.1, -4.35, 0.62], [-10.4, -4.5, 0.5], [-9.9, -4.55, 0.42], [-5.1, -4.4, 0.6], [-5.6, -4.55, 0.5], [-4.75, -4.7, 0.42], [22.4, -5.9, 0.7], [23.0, -6.1, 0.5], [11.7, -9.0, 1.0], [12.8, -9.4, 0.9], [-13.4, -7.4, 0.8], [-16.4, -7.9, 0.9], [-26.4, -7, 1.1], [44.6, -5.6, 0.6], [52.5, -6.5, 1.2]] as const) wall.bush.push({ x, z, s }, { x: x + some(0.2), z: z + some(0.12), s: s * 0.8 });
  const leaf = { scan: 'shrub', cut: true, thin: 0.5, rough: 0.55, wind: 0.05 };
  plants(root, 'shrub', [1, 3], leaf, wall.bush.map((q) => ({ ...q, tone: [1.0, 1.2, 0.85] as Rgb })));
  plants(root, 'gazania', [3, 2, 7], { scan: 'gazania', deep: 0.8, rough: 0.7 }, wall.flower.map((q) => ({ ...q, tone: ([[1, 0.55, 0.5], [1, 0.8, 0.7], [0.9, 0.4, 0.55]] as Rgb[])[Math.floor(Math.random() * 3)]! })));
  // What nobody planted: at the foot of walls, along the fence, between the stones.
  { const wild: Spot[] = [], low: Spot[] = [], tufts: Spot[] = [];
    for (let k = 0; k < 54; k++) wild.push({ x: k < 34 ? FIELD - 0.4 - Math.random() * 15 : -10.6 + Math.random() * 6, z: k < 34 ? -5.6 + some(0.25) : -4.62 + some(0.06), s: 0.8 + Math.random() * 1.1, lean: 0.12 });
    for (let k = 0; k < 44; k++) low.push({ x: k < 26 ? -26 + Math.random() * 15 : -10.8 + Math.random() * 6.4, z: k < 26 ? -5 + Math.random() * 7 : -4.4 + Math.random() * 2.8, s: 0.9 + Math.random() * 0.8, y: 0.01 });
    for (let k = 0; k < 300; k++) { const a = Math.random(); tufts.push(a < 0.55 ? { x: -26 + Math.random() * 15, z: -9 + Math.random() * 12, s: 0.8 + Math.random() * 0.9, lean: 0.15 } : a < 0.72 ? { x: -10.8 + Math.random() * 6.4, z: -4.6 + some(0.12) + Math.random() ** 3 * 2.4, s: 0.5 + Math.random() * 0.5, lean: 0.15 } : { x: -4 + Math.random() * 48, z: -5.0 + some(0.03), s: 0.22 + Math.random() * 0.3, lean: 0.3 }); }
    const few = strong ? 1 : 0.5, part = (l: Spot[]): Spot[] => l.slice(0, Math.round(l.length * few));
    plants(root, 'nettle', [0, 1, 2, 3], { scan: 'nettle', cut: true, thin: 0.5, wind: 0.08, rough: 0.6 }, part(wild).map((q) => ({ ...q, tone: [0.6, 0.72, 0.5] as Rgb })), false);
    plants(root, 'weed', [0, 1, 2], { scan: 'weed', cut: true, thin: 0.4, rough: 0.6 }, part(low).map((q) => ({ ...q, tone: [0.65, 0.75, 0.55] as Rgb })), false);
    plants(root, 'tuft', [0, 2, 0, 4], { scan: 'tuft', cut: true, thin: 0.5, wind: 0.12, rough: 0.6 }, part(tufts).map((q) => ({ ...q, tone: [0.55, 0.62, 0.42] as Rgb })), false).forEach((m) => quiet.push(m)); }
  // Two old trees, and one at the gate.
  { const bark = new Kit(); for (const [x, z, h] of [[-12.6, -7.7, 6.4], [12.25, -10.2, 7.6], [53.5, -8.5, 7.5]] as const) quiet.push(...oak(root, bark, x, z, h, strong)); bark.finish(root, surfaces); }
  root.add(grass(strong ? 90000 : 22000));

  // Hills with firs, a mill that turns, and the lights of another village.
  const sails = new THREE.Group();
  { const high = (x: number, z: number): number => 1.2 * noise(x * 0.05, 1, z * 0.05) * 3 + (-z - 34) * 0.12 + 1.4 * noise(x * 0.021 + 4, 3, z * 0.03) * 3 + 1.5;
    const land = new THREE.PlaneGeometry(300, 110, 90, 40).rotateX(-Math.PI / 2).translate(10, 0, -88), l = land.getAttribute('position'); for (let k = 0; k < l.count; k++) l.setY(k, high(l.getX(k), l.getZ(k)) - 0.3); land.computeVertexNormals();
    root.add(new THREE.Mesh(land, new THREE.MeshStandardMaterial({ color: 0x070b06, roughness: 1 })));
    const near: Spot[] = [], far: Spot[] = [], card = { scan: 'fir', cut: true, thin: 0.25, rough: 0.7, deep: 0.8 };
    for (let k = 0; k < (strong ? 46 : 20); k++) { const x = k % 2 ? -46 + Math.random() * 28 : 45 + Math.random() * 26, z = -19 - Math.random() * 14; if (Math.hypot(x + 29, z + 27) > 7) near.push({ x, y: z < -33 ? high(x, z) - 0.4 : 0, z, s: 0.75 + Math.random() * 0.55, high: 1 + Math.random() * 0.3, lean: 0.02, tone: [0.42, 0.52, 0.46] }); }
    for (let k = 0; k < (strong ? 3400 : 1500); k++) { const z = -35 - Math.random() ** 1.5 * 80, x = 8 + some(46 - z * 0.75); far.push({ x, y: high(x, z) - 0.6, z, s: 0.8 + Math.random() * 0.8, high: 0.95 + Math.random() * 0.4, ry: some(0.3), tone: [0.5, 0.66, 0.66] }); }
    quiet.push(...crowd(root, fir(17, 8), look(card), near, { cast: false, wide: 30 })); forest(renderer).forEach((g, k) => quiet.push(...crowd(root, g, look({ ...card, scan: 'forest', thin: 0 }), far.filter((_, i) => i % 3 === k), { cast: false, wide: 60 })));
    const trunk = new THREE.CylinderGeometry(0.05, 0.2, 9, 7).translate(0, 4.5, 0), bark = new Kit(); for (const t of near) bark.shape('limb', trunk, [0.1, 0.08, 0.065], new THREE.Matrix4().makeScale(t.s!, t.s! * t.high!, t.s!).setPosition(t.x, t.y! - 0.3, t.z)); 
    // The mill.
    const mx = -29, mz = -27; bark.turned('plaster', mx, 0, mz, [[2.9, 0], [2.6, 2.5], [2.05, 8.2]], PLASTER.white, 40); bark.turned('wood', mx, 8.1, mz, [[2.45, 0], [2.4, 0.25], [2.0, 1.2], [1.2, 2.1], [0, 2.5]], [0.12, 0.08, 0.06], 28); bark.turned('wood', mx, 2.6, mz, [[2.6, 0], [3.5, 0], [3.5, 0.12], [2.6, 0.12]], WOOD, 28); for (let k = 0; k < 22; k++) { const a = (k / 22) * 6.283; bark.bar('wood', [mx + Math.cos(a) * 3.42, 2.7, mz + Math.sin(a) * 3.42], [mx + Math.cos(a) * 3.42, 3.6, mz + Math.sin(a) * 3.42], 0.035, WOOD); }
    bark.finish(root, surfaces); sails.position.set(mx + 0.5, 8.9, mz + 2.9); sails.rotation.y = 0.22;
    for (let k = 0; k < 4; k++) { const arm = new Kit(); arm.place.makeRotationZ((k / 4) * Math.PI * 2); arm.box('wood', 0, 3.1, 0, 0.16, 6.2, 0.14, [0.2, 0.15, 0.11]); for (let y = 1.2; y < 6.2; y += 0.42) arm.box('wood', 0.55, y, 0.04, 1.2, 0.045, 0.04, [0.26, 0.2, 0.15]); for (const q of [0.4, 0.78, 1.14]) arm.box('wood', q, 3.65, 0.06, 0.04, 5.0, 0.03, [0.26, 0.2, 0.15]); arm.box('paint', 0.32, 3.65, 0.09, 0.55, 4.8, 0.012, [0.42, 0.38, 0.31]); arm.finish(sails, surfaces); }
    root.add(sails); panes.add(mx + 0.1, 4.6, mz + 2.62, 0.55, 0.75, 0.9);
    const lights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.9, 0.8), fog: false }), 26), m = new THREE.Matrix4(); for (let k = 0; k < 26; k++) { const x = -44 + Math.random() * 16, z = -78 + some(7); lights.setMatrixAt(k, m.makeTranslation(x, high(x, z) + 0.5, z)); } root.add(lights); }

  return { root, panes, lamps, sails, quiet, chimneys };
};

/** Blades that give to the wind, and lie down under the beam. */
const grass = (count: number): THREE.Mesh => {
  const g = new THREE.InstancedBufferGeometry(), p: number[] = [], i: number[] = [], parts = 3;
  for (let s = 0; s <= parts; s++) for (const q of [-1, 1]) p.push(q, s / parts, 0);
  for (let s = 0; s < parts; s++) { const a = s * 2; i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3)); g.setIndex(i);
  const at: number[] = [], own: number[] = [];
  while (at.length < count * 3) {
    const garden = Math.random() < 0.13, x = garden ? -7.6 + some(3.5) : FIELD - Math.random() * 15 + some(0.7), z = garden ? -3.2 + some(1.7) : -10 + Math.random() ** 0.8 * 17;
    const thick = noise(x * 0.8, 4, z * 0.8) + 0.5 * noise(x * 2.7, 1, z * 2.7);
    if (Math.random() > 0.55 + 0.6 * thick) continue;
    // A path to the door.
    if (garden && Math.abs(x + 7.45 + 0.2 * Math.sin(z * 2)) < 0.42) continue;
    at.push(x, 0, z); own.push((garden ? 0.075 : 0.13) * (0.45 + Math.random() * 0.9 + 0.7 * Math.max(0, thick)), Math.random() * 6.283, Math.random(), 0.0035 + Math.random() * 0.0035);
  }
  g.setAttribute('iAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 3)); g.setAttribute('iOwn', new THREE.InstancedBufferAttribute(new Float32Array(own), 4));
  g.instanceCount = count;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide, color: 0xffffff });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air, party);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 iAt; attribute vec4 iOwn; uniform float uLife, uBeat; uniform vec4 uPool; varying vec3 vTone;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(cos(iOwn.y) * .5, 1., sin(iOwn.y) * .5 + .35));')
      .replace('#include <begin_vertex>', `
        float u = position.y, l = iOwn.x; vec2 away = iAt.xz - uPool.xy; float d = length(away), press = uPool.w * smoothstep(uPool.z * 1.5, uPool.z * .3, d);
        vec2 lean = vec2(cos(iOwn.y), sin(iOwn.y)) * .45 + .3 * vec2(sin(uLife * 1.3 + iAt.x * .8 + iAt.z * .5), .5 * sin(uLife * 1.1 + iAt.x * .6)) + .12 * vec2(sin(uLife * 5. + iOwn.z * 30.));
        lean += normalize(away + .001) * press * (1.5 + .5 * sin(uLife * 19. + d * 7. + iOwn.z * 9.));
        vec3 transformed = iAt + vec3(lean.x * l * u * u, l * u / (1. + .6 * dot(lean, lean) * u), lean.y * l * u * u);
        transformed.x += position.x * iOwn.w * (1. - u * u * .9);
        vTone = mix(vec3(.022, .042, .010), mix(vec3(.075, .125, .028), vec3(.19, .15, .05), step(.86, iOwn.z)), u) * (.7 + .6 * iOwn.z);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTone;').replace('#include <color_fragment>', 'diffuseColor.rgb = vTone;')
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  const made = new THREE.Mesh(g, m);
  made.frustumCulled = false;
  made.receiveShadow = true;
  made.name = 'grass';
  made.onBeforeRender = () => { g.instanceCount = Math.round(count * plenty.k); };
  return made;
};
