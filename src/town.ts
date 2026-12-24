import * as THREE from 'three';
import { FIELD } from './ground';
import { Kit } from './kit';
import type { Rgb } from './kit';
import { plenty, strands } from './hair';
import { air, noise, solid } from './sdf';

const some = (a: number): number => (Math.random() * 2 - 1) * a;
const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)]!;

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

const PLASTER = { ochre: [0.5, 0.31, 0.13], rose: [0.46, 0.23, 0.17], slate: [0.24, 0.32, 0.37], cream: [0.55, 0.47, 0.34], sage: [0.27, 0.33, 0.22], white: [0.6, 0.57, 0.5] } satisfies Record<string, Rgb>;
const WOOD: Rgb = [0.13, 0.075, 0.04], STONE: Rgb = [0.27, 0.25, 0.225], IRON: Rgb = [0.05, 0.052, 0.056];

export type Town = { root: THREE.Group; panes: Panes; lamps: THREE.PointLight[]; quiet: THREE.Object3D[]; /** Smoke comes out here. */ chimneys: THREE.Vector3[] };

export const town = (strong: boolean): Town => {
  const root = new THREE.Group(), kit = new Kit(), panes = new Panes(), chimneys: THREE.Vector3[] = [], quiet: THREE.Object3D[] = [];
  const surfaces: Record<string, THREE.Material> = {
    plaster: solid({ grain: [3, 2.2, 3], bump: 0.006, roughness: 0.93, contrast: 0.5, scan: { name: 'plaster', size: 2.1, deep: 0.8 }, still: true }),
    wood: solid({ grain: [70, 9, 70], bump: 0.002, roughness: 0.74, contrast: 0.7, scan: { name: 'planks', size: 1.5, deep: 0.7 }, still: true }),
    paint: solid({ grain: [120, 22, 120], bump: 0.0012, roughness: 0.52, contrast: 0.4, still: true }),
    stone: solid({ grain: [16, 16, 16], bump: 0.006, roughness: 0.86, contrast: 0.75, crack: 0.6, still: true }),
    iron: solid({ grain: [90, 90, 90], bump: 0.0008, roughness: 0.46, contrast: 0.5, metal: 0.75 }),
    brass: solid({ grain: [150, 150, 150], bump: 0.0004, roughness: 0.3, contrast: 0.4, metal: 1 }),
    brick: solid({ grain: [26, 26, 26], bump: 0.004, roughness: 0.92, contrast: 0.7, still: true }),
  };

  // ---- Houses ----
  const tiles: { at: THREE.Matrix4; color: THREE.Color }[] = [];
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
      flowers.push([cx, y + 0.09, z + 0.17, w * 0.45]);
    }
    return [x, y, w, h];
  };
  const flowers: [number, number, number, number][] = [];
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
  const roof = (x: number, z: number, w: number, y: number, rise: number, deep: number, tint: Rgb): void => {
    const run = deep / 2 + 0.38, slope = Math.hypot(run, rise), a = Math.atan2(rise, run), tw = 0.215, th = 0.3;
    kit.box('wood', x + w / 2, y + rise / 2 - 0.05, z + 0.38 - run / 2, w + 0.3, 0.05, slope, WOOD, { rx: a });
    kit.box('wood', x + w / 2, y + rise / 2 - 0.05, z + 0.38 - run * 1.5, w + 0.3, 0.05, slope, WOOD, { rx: -a });
    const cols = Math.round((w + 0.34) / tw), rows = Math.ceil(slope / (th * 0.78));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const u = (r * th * 0.78 + 0.1) / slope;
      if (u > 1) continue;
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(a + 0.06 + some(0.02), some(0.035), some(0.02)));
      m.setPosition(x - 0.17 + (c + 0.5) * tw + some(0.006), y - 0.02 + rise * u + 0.012 + some(0.004), z + 0.38 - run * u);
      const shade = 0.62 + Math.random() * 0.6, moss = Math.max(0, noise(c * 0.35 + x, r * 0.35, 3)) * 0.9;
      tiles.push({ at: m, color: new THREE.Color(tint[0] * shade * (1 - moss * 0.7), tint[1] * shade * (1 - moss * 0.15), tint[2] * shade * (1 - moss * 0.4)) });
    }
    for (let c = 0; c < (w + 0.3) / 0.33; c++) kit.bar('brick', [x - 0.15 + c * 0.33, y + rise + 0.015 + some(0.006), z + 0.38 - run], [x + 0.2 + c * 0.33, y + rise + 0.03, z + 0.38 - run], 0.1, [tint[0] * 0.8, tint[1] * 0.8, tint[2] * 0.8], 0.09);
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
    for (let r = 0; r < h / 0.082; r++) for (let k = 0; k < 3; k++) for (const s of [0, 1]) {
      const c = 0.7 + Math.random() * 0.6, o = (r % 2 ? 0.06 : -0.06);
      kit.box('brick', x - 0.24 + k * 0.24 + o * 0.5, y + r * 0.082, z + (s ? 0.2 : -0.2), 0.228, 0.071, 0.11, [0.3 * c, 0.115 * c, 0.07 * c], { b: 0.007 });
      if (k < 2) kit.box('brick', x + (s ? 0.33 : -0.33), y + r * 0.082, z - 0.12 + k * 0.24, 0.11, 0.071, 0.2, [0.28 * c, 0.11 * c, 0.07 * c], { b: 0.007 });
    }
    kit.box('stone', x, y + h + 0.03, z, 0.92, 0.09, 0.68, STONE);
    for (const s of [-1, 1]) kit.turned('brick', x + s * 0.2, y + h + 0.07, z, [[0.1, 0], [0.12, 0.03], [0.095, 0.08], [0.085, 0.36], [0.11, 0.39], [0.105, 0.42], [0.08, 0.42], [0.075, 0.2]], [0.36, 0.17, 0.1], 14);
    chimneys.push(new THREE.Vector3(x, y + h + 0.5, z));
  };
  const house = (x: number, z: number, w: number, h: number, o: { color: Rgb; holes: Hole[]; rise: number; deep?: number; tint?: Rgb }): void => {
    const deep = o.deep ?? 6;
    kit.wall('plaster', x, 0, z, w, h, o.holes, o.color);
    // The sides, up to the ridge.
    for (const s of [0, 1]) {
      const sx = x + s * w, n: Rgb = [s ? 1 : -1, 0, 0], p = [[sx, 0, z], [sx, 0, z - deep], [sx, h, z - deep], [sx, h + o.rise * (deep / (deep + 0.76)), z - deep / 2], [sx, h, z]].flat();
      kit.add('plaster', p, Array.from({ length: 5 }, () => n).flat(), s ? [0, 1, 2, 0, 2, 3, 0, 3, 4] : [0, 2, 1, 0, 3, 2, 0, 4, 3], o.color);
    }
    // A plinth of rough stones.
    for (let k = 0, at = x; at < x + w - 0.05; k++) { const l = Math.min(0.32 + Math.random() * 0.34, x + w - at); const mid = at + l / 2; if (!o.holes.some((q) => q[1] < 0.3 && mid > q[0] - l / 2 - 0.14 && mid < q[0] + q[2] + l / 2 + 0.14)) for (const r of [0, 1]) kit.box('stone', mid + (r ? some(0.05) : 0), 0.26 + r * 0.24, z + 0.02, l - 0.012, 0.228, 0.12 + some(0.02), STONE, { b: 0.03 }); at += l; }
    roof(x, z, w, h, o.rise, deep, o.tint ?? [0.34, 0.125, 0.065]);
  };
  const timber = (x: number, y: number, z: number, w: number, h: number, posts: number[]): void => {
    for (const p of [0, ...posts, w]) kit.box('wood', x + Math.min(w - 0.08, Math.max(0.08, p)), y + h / 2, z + 0.03, 0.16, h, 0.1, WOOD, { rz: some(0.006), b: 0.02 });
    for (const q of [0.08, h - 0.08]) kit.box('wood', x + w / 2, y + q, z + 0.035, w, 0.17, 0.11, WOOD, { b: 0.02 });
  };
  const brace = (a: [number, number], b: [number, number], z: number): void => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); kit.box('wood', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z + 0.022, l, 0.13, 0.08, WOOD, { rz: Math.atan2(b[1] - a[1], b[0] - a[0]), b: 0.018 }); };
  const lantern = (x: number, y: number, z: number): void => {
    kit.bar('iron', [x, y + 0.2, z - 0.24], [x, y + 0.3, z], 0.012, IRON); kit.bar('iron', [x, y + 0.3, z], [x, y + 0.16, z], 0.008, IRON);
    kit.turned('iron', x, y, z, [[0.0, 0.17], [0.03, 0.16], [0.1, 0.09], [0.085, 0.085]], IRON, 6); kit.turned('iron', x, y, z, [[0.0, -0.13], [0.06, -0.125], [0.062, -0.1], [0, -0.1]], IRON, 6);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; kit.bar('iron', [x + Math.cos(a) * 0.06, y - 0.11, z + Math.sin(a) * 0.06], [x + Math.cos(a) * 0.082, y + 0.09, z + Math.sin(a) * 0.082], 0.005, IRON, 0.005, 5); }
    glows.push([x, y - 0.02, z, 0.034]);
  };
  const glows: [number, number, number, number][] = [];

  const blue: Rgb = [0.05, 0.14, 0.2], green: Rgb = [0.06, 0.16, 0.09], red: Rgb = [0.27, 0.035, 0.03];
  // Grandma's cottage.
  { const z = -4.9, x = -10.7; house(x, z, 6.2, 2.72, { color: PLASTER.white, rise: 2.7, deep: 5, tint: [0.2, 0.13, 0.09], holes: [windowAt(x + 0.95, 1.02, z, 1.05, 1.02, { lit: 0.85, shutters: green, box: true }), doorAt(x + 2.75, z, 0.94, 2.02, [0.1, 0.2, 0.22]), windowAt(x + 4.4, 1.02, z, 1.05, 1.02, { lit: 0, shutters: green, box: true, who: true })] });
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
  for (const [x, z, w, h, c] of [[-9, -15, 6, 3.6, PLASTER.ochre], [-2.6, -17, 5, 5.4, PLASTER.rose], [9.4, -16.5, 6.5, 6, PLASTER.cream], [18, -17, 7, 5.6, PLASTER.slate], [25, -14, 6, 5, PLASTER.white]] as [number, number, number, number, Rgb][])
    house(x, z, w, h, { color: c, rise: 2.8, holes: [windowAt(x + w * 0.2, h - 1.6, z, 0.9, 1.1, { lit: Math.random() < 0.5 ? 0.8 : 0 }), windowAt(x + w * 0.64, h - 1.6, z, 0.9, 1.1, { lit: Math.random() < 0.4 ? 0.7 : 0 })] });
  { const x = 4.4, z = -25, w = 3.9; kit.wall('plaster', x, 0, z, w, 13.2, [[x + 1.35, 8.2, 1.2, 1.9]], PLASTER.white); for (const s of [0, 1]) kit.box('plaster', x + s * w, 6.6, z - 2, 0.3, 13.2, 4, PLASTER.white);
    for (const y of [7.4, 13.2]) kit.box('stone', x + w / 2, y, z + 0.02, w + 0.5, 0.28, 0.4, STONE);
    kit.turned('paint', x + w / 2, 13.2, z - 1.9, [[2.7, 0], [2.4, 0.5], [2.35, 1.1], [1.7, 1.8], [0.8, 2.3], [0.62, 2.9], [0.66, 3.4], [0.3, 3.9], [0.05, 6.2]], [0.1, 0.17, 0.14], 8);
    kit.turned('brass', x + w / 2, 19.4, z - 1.9, [[0, 0], [0.13, 0.06], [0.16, 0.16], [0.13, 0.26], [0, 0.32]], [0.6, 0.42, 0.14]); }

  // ---- The street ----
  // A kerb and the pavement behind it.
  for (let x = FIELD + 0.9; x < 27; x += 0.92) kit.box('stone', x + 0.45, 0.055, -5.15, 0.905, 0.15, 0.2, [0.3, 0.285, 0.265], { b: 0.022 });
  for (let x = FIELD + 0.9; x < 27; x += 0.62) for (let k = 0; k < 4; k++) if (!(x < -4.4 && k > -1)) kit.box('stone', x + 0.31 + (k % 2) * 0.2, 0.052 + some(0.004), -5.52 - k * 0.55, 0.608, 0.13, 0.54, [0.2, 0.19, 0.18], { b: 0.012 });
  // The plinth of the monument, with steps.
  for (const [w, y, h] of [[2.9, 0.1, 0.22], [2.3, 0.31, 0.22]] as const) kit.box('stone', 0.2, y, -2.75, w, h, w * 0.86, STONE, { b: 0.03 });
  kit.box('stone', 0.2, 0.86, -2.75, 1.34, 0.9, 1.12, [0.33, 0.31, 0.28], { b: 0.025 }); kit.box('stone', 0.2, 0.47, -2.75, 1.56, 0.14, 1.34, STONE, { b: 0.04 }); kit.box('stone', 0.2, 1.36, -2.75, 1.6, 0.14, 1.36, STONE, { b: 0.04 });
  kit.box('brass', 0.2, 0.88, -2.178, 0.72, 0.4, 0.03, [0.34, 0.23, 0.09]);
  for (let k = 0; k < 4; k++) kit.box('brass', 0.2, 1.0 - k * 0.075, -2.16, 0.52 - (k === 3 ? 0.26 : 0), 0.022, 0.01, [0.6, 0.44, 0.18], { b: 0.002 });
  for (const [a, b] of [[-1, 1], [1, 1]] as const) { const px = 0.2 + a * 1.75, pz = -2.75 + b * 1.45; kit.turned('iron', px, 0, pz, [[0.11, 0], [0.1, 0.08], [0.055, 0.14], [0.048, 0.62], [0.075, 0.67], [0.07, 0.74], [0, 0.79]], IRON, 14); }
  { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const u = i / 8; return new THREE.Vector3(-1.55 + u * 3.5, 0.62 - 0.24 * Math.sin(Math.PI * u), -1.3); })), 40, 0.017, 6); kit.shape('iron', g, IRON); }
  // A bench, a barrel, flower tubs, a post box, a drain.
  { const x = -2.6, z = -4.2; for (const s of [-1, 1]) { kit.box('iron', x + s * 0.62, 0.22, z, 0.05, 0.44, 0.42, IRON); kit.box('iron', x + s * 0.62, 0.62, z - 0.24, 0.05, 0.5, 0.05, IRON, { rx: -0.16 }); } for (let k = 0; k < 4; k++) kit.box('wood', x, 0.46, z - 0.17 + k * 0.115, 1.62, 0.036, 0.1, [0.3, 0.17, 0.08]); for (let k = 0; k < 3; k++) kit.box('wood', x, 0.6 + k * 0.125, z - 0.225 - k * 0.02, 1.62, 0.1, 0.034, [0.3, 0.17, 0.08], { rx: -0.16 }); }
  for (const [x, z] of [[4.9, -6.7], [12.75, -5.75], [-4.3, -6.6]] as const) { kit.turned('wood', x, 0.1, z, [[0, 0], [0.24, 0], [0.31, 0.24], [0.27, 0.5], [0.25, 0.5], [0.25, 0.44], [0, 0.44]], [0.27, 0.15, 0.07], 18); for (const y of [0.18, 0.44]) kit.turned('iron', x, y, z, [[0.285 + (y < 0.3 ? 0.015 : 0.008), 0], [0.29 + (y < 0.3 ? 0.02 : 0.004), 0.045]], IRON, 18); flowers.push([x, 0.58, z, 0.2]); }
  { const x = 12.0, z = -4.95; kit.turned('paint', x, 0.1, z, [[0.2, 0], [0.21, 0.08], [0.17, 0.1], [0.17, 1.12], [0.21, 1.15], [0.215, 1.21], [0.18, 1.29], [0.08, 1.36], [0, 1.37]], red, 26); kit.box('iron', x, 1.08, z + 0.165, 0.2, 0.026, 0.03, [0.01, 0.01, 0.01]); }
  { const g = new THREE.CylinderGeometry(0.34, 0.34, 0.03, 28); kit.shape('iron', g, IRON, new THREE.Matrix4().makeTranslation(3.4, 0.006, 0.4)); for (let k = -3; k <= 3; k++) kit.box('iron', 3.4 + k * 0.085, 0.024, 0.4, 0.03, 0.012, 2 * Math.sqrt(0.09 - (k * 0.085) ** 2), IRON); }
  // Bunting left from some summer feast, on wires across the square.
  const flags: [THREE.Vector3, number][] = [];
  for (const [a, b, sag] of [[[-4.6, 5.0, -6.9], [1.6, 5.7, -7.3], 0.7], [[1.7, 5.7, -7.3], [11.2, 4.9, -6.8], 1.1], [[11.4, 4.8, -6.8], [19.4, 5.3, -6.9], 0.9]] as [Rgb, Rgb, number][]) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), at = (u: number): THREE.Vector3 => A.clone().lerp(B, u).add(new THREE.Vector3(0, -sag * 4 * u * (1 - u), 0.55));
    kit.shape('iron', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 14 }, (_, i) => at(i / 13))), 50, 0.006, 4), IRON);
    const n = Math.round(A.distanceTo(B) / 0.34);
    for (let k = 1; k < n; k++) flags.push([at(k / n), k]);
  }

  // ---- The field ----
  for (let x = -27; x < FIELD - 0.2; x += 2.1) { kit.box('wood', x, 0.6, -5.6 + some(0.08), 0.13, 1.25, 0.13, [0.24, 0.16, 0.1], { ry: some(0.4), rz: some(0.07), b: 0.025 }); for (const y of [0.45, 0.95]) kit.box('wood', x + 1.05, y + some(0.03), -5.52, 2.2, 0.11, 0.045, [0.26, 0.17, 0.1], { rz: some(0.03) }); }
  { const x = -25, z = -13, w = 8; kit.wall('wood', x, 0, z, w, 3.2, [[x + 2.8, 0, 2.4, 2.7]], [0.3, 0.09, 0.055]); kit.add('wood', [x + w, 0, z, x + w, 0, z - 7, x + w, 3.2, z - 7, x + w, 5.6, z - 3.5, x + w, 3.2, z], Array.from({ length: 5 }, () => [1, 0, 0]).flat(), [0, 1, 2, 0, 2, 3, 0, 3, 4], [0.3, 0.09, 0.055]); roof(x, z, w, 3.2, 2.5, 7, [0.16, 0.12, 0.1]); kit.box('wood', x + 4, 1.35, z - 0.2, 2.4, 2.7, 0.08, [0.2, 0.06, 0.04]); for (const s of [-1, 1]) kit.box('wood', x + 4, 1.35, z - 0.14, 3.4, 0.14, 0.05, [0.5, 0.46, 0.4], { rz: s * 0.84 }); }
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

  // Tiles.
  { const g = new THREE.CylinderGeometry(0.128, 0.142, 0.32, 7, 1, true, -1.15, 2.3); g.rotateX(-Math.PI / 2); g.translate(0, -0.085, 0); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ roughness: 0.72, side: THREE.DoubleSide }), all = new THREE.InstancedMesh(g, m, tiles.length);
    tiles.forEach((t, i) => { all.setMatrixAt(i, t.at); all.setColorAt(i, t.color); });
    all.receiveShadow = true; all.castShadow = false; all.frustumCulled = false; root.add(all); quiet.push(all); }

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
  const leafy = (key: string, blobs: [number, number, number, number][], o: { count: number; length: number; width: number; colors: [Rgb, Rgb]; fall?: number; out?: number }): void => {
    const p: number[] = [], n: number[] = [], i: number[] = [];
    for (const [x, y, z, r] of blobs) { const g = new THREE.IcosahedronGeometry(1, 3), q = g.getAttribute('position'), from = p.length / 3;
      for (let k = 0; k < q.count; k++) { const a = q.getX(k), b = q.getY(k), c = q.getZ(k), s = r * (1 + 0.24 * noise(a * 2.3 + x * 3, b * 2.3, c * 2.3 + z)); p.push(x + a * s, y + b * s * 0.86, z + c * s); n.push(a, b, c); i.push(from + k); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(i);
    const dark = new THREE.Mesh(g.clone().scale(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x060a04, roughness: 1 })); dark.castShadow = true; root.add(dark);
    const made = strands(key, g, { count: Math.round(o.count * (strong ? 1 : 0.4)), length: o.length, width: o.width, fall: o.fall ?? 0.3, lie: 0.5, out: o.out ?? 0.8, tuft: 0.15, curl: 0.5, colors: o.colors, rough: 0.55 }); root.add(made); quiet.push(made);
  };
  const leaf: [Rgb, Rgb] = [[0.018, 0.045, 0.012], [0.06, 0.115, 0.03]];
  leafy('bush', [[-11.0, 0.34, -4.3, 0.5], [-10.2, 0.28, -4.45, 0.38], [-5.0, 0.36, -4.35, 0.5], [-5.7, 0.26, -4.5, 0.34], [22.4, 0.5, -5.2, 0.6]], { count: 15000, length: 0.085, width: 0.017, colors: leaf });
  // Two trees.
  for (const [x, z, h] of [[-12.3, -7.4, 4.4], [12.2, -9.4, 5.6]] as const) {
    const trunk = new THREE.CatmullRomCurve3([[0, -0.2, 0], [0.06, 1, 0.05], [-0.08, 2.1, 0], [0.12, h * 0.72, 0.1], [0.05, h, 0]].map((q) => new THREE.Vector3(x + q[0]!, q[1], z + q[2]!)));
    const bark = new Kit(), g = new THREE.TubeGeometry(trunk, 22, 0.2, 12), p = g.getAttribute('position');
    for (let k = 0; k < p.count; k++) { const y = p.getY(k), c = trunk.getPoint(Math.min(1, Math.max(0, y / h))), q = (1.25 - y / h * 0.8 + 0.8 * Math.exp(-Math.max(0, y) * 3.4)) * (1 + 0.16 * noise(p.getX(k) * 9, y * 1.4, p.getZ(k) * 9)); p.setX(k, c.x + (p.getX(k) - c.x) * q); p.setZ(k, c.z + (p.getZ(k) - c.z) * q); }
    g.computeVertexNormals(); bark.shape('wood', g, [0.16, 0.11, 0.075]);
    for (const [a, r] of [[0.4, 1.4], [2.3, 1.3], [3.6, 1.5], [5.1, 1.2]] as const) bark.bar('wood', [x, h * 0.6, z], [x + Math.cos(a) * r, h * 0.95, z + Math.sin(a) * r * 0.8], 0.085, [0.16, 0.11, 0.075], 0.035);
    bark.finish(root, surfaces);
    leafy(`tree${x}`, [[x, h + 0.7, z, 1.3], [x - 1.2, h + 0.15, z + 0.3, 1.0], [x + 1.2, h + 0.2, z, 1.05], [x + 0.3, h + 0.1, z + 0.9, 0.95], [x - 0.4, h + 1.5, z - 0.2, 0.95], [x + 0.7, h + 1.25, z + 0.1, 0.8]], { count: 26000, length: 0.15, width: 0.034, colors: leaf, fall: 0.5 });
  }
  // Geraniums.
  { const g = new THREE.BufferGeometry(), p: number[] = [], n: number[] = [];
    for (const [x, y, z, w] of flowers) for (let k = 0; k < 60; k++) { p.push(x + some(w), y + Math.random() * 0.05, z + some(0.07)); const a = some(0.8), b = some(0.8) + 0.3; const l = Math.hypot(a, 1, b); n.push(a / l, 1 / l, b / l); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    root.add(strands('stalks', g, { count: flowers.length * 260, length: 0.16, width: 0.011, fall: 0.35, lie: 0, out: 1, tuft: 0.1, colors: leaf, rough: 0.6 }));
    const heads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.7 }), flowers.length * 46); let i = 0;
    for (const [x, y, z, w] of flowers) { const tone = pick([0xb01218, 0xb01218, 0xa82a55, 0xb9a794]); for (let k = 0; k < 46; k++, i++) { const c = Math.floor(k / 6), cx = x + Math.sin(c * 2.4 + x) * w * 0.9, cy = y + 0.1 + 0.07 * Math.abs(Math.sin(c * 5.1 + x)), cz = z + 0.07 * Math.sin(c * 3.3); heads.setMatrixAt(i, new THREE.Matrix4().makeScale(0.017, 0.013, 0.017).setPosition(cx + some(0.03), cy + some(0.02), cz + some(0.03))); heads.setColorAt(i, new THREE.Color(tone).multiplyScalar(0.7 + Math.random() * 0.6)); } }
    heads.receiveShadow = true; root.add(heads); }
  root.add(grass(strong ? 90000 : 22000));

  // Hills with dark firs, and the lights of another village.
  { const cone = new THREE.ConeGeometry(1, 3.4, 6, 4), q = cone.getAttribute('position'); for (let k = 0; k < q.count; k++) { const y = q.getY(k), s = 1 + 0.35 * Math.sin(y * 7) ; q.setX(k, q.getX(k) * s); q.setZ(k, q.getZ(k) * s); } cone.computeVertexNormals();
    const high = (x: number, z: number): number => 1.2 * noise(x * 0.05, 1, z * 0.05) * 3 + (-z - 34) * 0.12 + 1.4 * noise(x * 0.021 + 4, 3, z * 0.03) * 3 + 1.5;
    const land = new THREE.PlaneGeometry(260, 110, 90, 40).rotateX(-Math.PI / 2).translate(0, 0, -88), l = land.getAttribute('position'); for (let k = 0; k < l.count; k++) l.setY(k, high(l.getX(k), l.getZ(k)) - 0.3); land.computeVertexNormals();
    root.add(new THREE.Mesh(land, new THREE.MeshStandardMaterial({ color: 0x0c1409, roughness: 1 })));
    const firs = new THREE.InstancedMesh(cone, new THREE.MeshStandardMaterial({ color: 0x0b140c, roughness: 1 }), 1500), m = new THREE.Matrix4();
    for (let k = 0; k < 1500; k++) { const z = -35 - Math.random() ** 1.6 * 90, x = some(38 - z * 0.75), s = 0.7 + Math.random() * 0.9; m.makeScale(s, s * (1 + Math.random() * 0.5), s).setPosition(x, high(x, z) + 1.2 * s, z); firs.setMatrixAt(k, m); }
    firs.frustumCulled = false; root.add(firs);
    const far = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.9, 0.8), fog: false }), 26); for (let k = 0; k < 26; k++) { const x = -44 + Math.random() * 16, z = -78 + some(7); far.setMatrixAt(k, m.makeTranslation(x, high(x, z) + 0.5, z)); } root.add(far); }

  const lamps: THREE.PointLight[] = [];
  return { root, panes, lamps, quiet, chimneys };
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
