import * as THREE from 'three';
import { air } from './sdf';
import type { Kit, Rgb } from './kit';
import type { Spot } from './nature';
import { PLASTER, WOOD, party } from './town';
import type { Lamp, Panes } from './town';

type Hole = [number, number, number, number];
type Tools = {
  kit: Kit; root: THREE.Group; panes: Panes; lamps: Lamp[]; glows: [number, number, number, number][]; barrel: Spot[]; bush: Spot[];
  roof: (x: number, z: number, w: number, y: number, rise: number, deep: number, tint: Rgb, tin?: boolean) => void;
  house: (x: number, z: number, w: number, h: number, o: { color: Rgb; holes: Hole[]; rise: number; deep?: number; tint?: Rgb; skin?: string }) => void;
  windowAt: (x: number, y: number, z: number, w: number, h: number, o?: { lit?: number; shutters?: Rgb; box?: boolean; who?: boolean; cross?: boolean; frame?: Rgb }) => Hole;
  doorAt: (x: number, z: number, w: number, h: number, color: Rgb) => Hole;
  timber: (x: number, y: number, z: number, w: number, h: number, posts: number[]) => void; brace: (a: [number, number], b: [number, number], z: number) => void;
  chimney: (x: number, y: number, z: number, h: number) => void; lantern: (x: number, y: number, z: number) => void;
};
const STONE: Rgb = [0.34, 0.31, 0.275], IRON: Rgb = [0.05, 0.052, 0.056], SAND: Rgb = [0.42, 0.37, 0.29];
/** Where the fountain stands. */
export const WELL = new THREE.Vector3(34.2, 0, -1.9);

/** Beyond the bathroom shop: a lane that goes up the hill, a cinema, an inn, and the old gate. */
export const quarter = (t: Tools): void => {
  const { kit, root, roof, house, windowAt, doorAt, timber, brace, chimney, lantern, panes, lamps, glows } = t;
  // ---- The lane ----
  const paper = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.05, 0.42) }), lit: THREE.Matrix4[] = [];
  const row = (x: number, s: 1 | -1, list: [z: number, long: number, high: number, color: Rgb, skin: string][]): void => { for (const [z, long, high, color, skin] of list) {
    // Walls that look across the lane, their windows, and roofs whose edge you see from below.
    kit.place.makeRotationY((s * Math.PI) / 2).setPosition(x, 0, z); const holes: Hole[] = [], n = Math.max(1, Math.floor(long / 1.9));
    for (let f = 0; f < Math.floor(high / 2.4); f++) for (let k = 0; k < n; k++) { const wx = (k + 0.5) * (long / n) - 0.42, wy = 1.0 + f * 2.3; holes.push([wx, wy, 0.84, 1.15]); kit.box('stone', wx + 0.42, wy - 0.05, 0.05, 1.05, 0.09, 0.24, STONE); kit.box('stone', wx + 0.42, wy + 1.22, 0.03, 1.02, 0.14, 0.08, STONE); for (const q of [0.03, 0.42, 0.81]) kit.box('paint', wx + q, wy + 0.57, -0.12, 0.05, 1.15, 0.06, [0.4, 0.37, 0.3]); kit.box('paint', wx + 0.42, wy + 0.7, -0.12, 0.84, 0.045, 0.06, [0.4, 0.37, 0.3]);
      for (const q of [-0.23, 1.07]) kit.box('paint', wx + q, wy + 0.57, 0.05, 0.4, 1.17, 0.035, [[0.06, 0.16, 0.09], [0.05, 0.14, 0.2], [0.27, 0.035, 0.03]][(k + f + Math.round(high)) % 3] as Rgb, { ry: q < 0 ? 0.15 : -0.15 });
      const on = Math.random() < 0.42; kit.box('iron', wx + 0.42, wy + 0.57, -0.2, 0.86, 1.17, 0.02, [0.01, 0.013, 0.02]); if (on) lit.push(kit.place.clone().multiply(new THREE.Matrix4().makeTranslation(wx + 0.42, wy + 0.57, -0.185))); }
    kit.wall(skin, 0, 0, 0, long, high, holes, color); kit.wall('rubble', -0.03, 0, 0.06, long + 0.06, 0.62, [], [0.27, 0.245, 0.22], 0.1); kit.box('stone', long / 2, 0.65, 0.05, long, 0.07, 0.15, STONE);
    roof(0, 0, long, high, 2.2, 4.6, [1, 0.92, 0.86]);
    kit.place.identity(); } };
  row(26.35, 1, [[-13, 6, 5.2, PLASTER.ochre, 'plaster'], [-19.3, 5.2, 6.4, PLASTER.rose, 'plaster'], [-24.8, 5, 5.4, PLASTER.cream, 'plaster'], [-30, 5.5, 6.2, PLASTER.sage, 'plaster']].map((q) => [(q[0] as number) + (q[1] as number), ...q.slice(1)] as [number, number, number, Rgb, string]));
  row(30.55, -1, [[-13.3, 5.4, 6.0, PLASTER.slate, 'plaster'], [-18.9, 6, 5.2, [0.4, 0.3, 0.26], 'brick'], [-25.2, 5, 6.6, PLASTER.white, 'plaster'], [-30.6, 5, 5.2, PLASTER.ochre, 'plaster']] as [number, number, number, Rgb, string][]);
  { const all = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.84, 1.15), paper, lit.length); lit.forEach((m, i) => { all.setMatrixAt(i, m); all.setColorAt(i, new THREE.Color(1, 0.8 + Math.random() * 0.3, 0.7 + Math.random() * 0.6).multiplyScalar(0.35 + Math.random() * 0.6)); }); all.computeBoundingSphere(); root.add(all); }
  // A wire over the lane with a lamp in the middle of it, three times.
  for (const [z, y] of [[-10, 4.5], [-18, 4.6], [-26, 4.7]] as const) { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[26.4, y + 0.4], [27.4, y + 0.15], [28.45, y], [29.5, y + 0.15], [30.5, y + 0.4]].map(([a, b]) => new THREE.Vector3(a, b, z))), 24, 0.012, 5); kit.shape('iron', g, IRON); kit.turned('iron', 28.45, y - 0.34, z, [[0, 0.32], [0.03, 0.3], [0.06, 0.16], [0.24, 0.05], [0.24, 0.03], [0, 0.06]], IRON, 20); glows.push([28.45, y - 0.32, z, 0.06]); lamps.push({ x: 28.45, y: y - 0.45, z, color: 0xffb870, power: z < -12 ? 26 : 16, reach: 12 }); }
  // At its end, a wall with a little door in it.
  kit.wall('rubble', 26, 0, -36.5, 5, 4.6, [], [0.34, 0.32, 0.29]); kit.box('paint', 28.4, 1.1, -36.4, 1.1, 2.2, 0.1, [0.2, 0.05, 0.03]); lamps.push({ x: 28.4, y: 2.9, z: -35.6, color: 0xffa050, power: 14, reach: 9 }); glows.push([28.4, 2.7, -36.2, 0.07]);

  // ---- The cinema ----
  { const x = 30.95, z = -7.4, w = 6.2, h = 7.3, dark: Rgb = [0.34, 0.225, 0.19];
    const holes: Hole[] = [windowAt(x + 1.72, 0.16, z, 1.3, 2.2, { lit: 1, frame: [0.45, 0.3, 0.1] }), windowAt(x + 3.18, 0.16, z, 1.3, 2.2, { lit: 1, frame: [0.45, 0.3, 0.1] }), ...[0, 1, 2].map((k) => windowAt(x + 0.85 + k * 1.75, 4.55, z, 1.0, 1.7, { lit: k === 1 ? 0.7 : 0, who: k !== 1, frame: [0.1, 0.09, 0.08] }))];
    kit.wall('brick', x, 0, z, w, h, holes, dark); for (const s of [0, 1]) kit.add('brick', [x + s * w, 0, z, x + s * w, 0, z - 9, x + s * w, h, z - 9, x + s * w, h, z], Array.from({ length: 4 }, () => [s ? 1 : -1, 0, 0]).flat(), s ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2], dark);
    for (const [k, q] of [0.2, 2.15, 4.05, 6.0].entries()) { kit.box('stone', x + q, 5.3, z + 0.09, 0.34, 4.0, 0.2, SAND, { b: 0.03 }); kit.box('stone', x + q, 7.4, z + 0.12, 0.46, 0.22, 0.3, SAND, { b: 0.04 }); if (k === 1 || k === 2) kit.box('stone', x + q, 8.3, z + 0.02, 0.3, 1.5, 0.3, SAND, { b: 0.04 }); }
    kit.box('stone', x + w / 2, 7.3, z + 0.06, w + 0.3, 0.2, 0.42, SAND, { b: 0.05 }); kit.box('stone', x + w / 2, 3.75, z + 0.06, w + 0.1, 0.16, 0.26, SAND, { b: 0.04 });
    kit.box('brick', x + w / 2, 8.1, z - 0.05, 2.9, 1.7, 0.3, dark); kit.box('stone', x + w / 2, 9.0, z - 0.03, 3.2, 0.16, 0.5, SAND, { b: 0.04 }); for (const s of [-1, 1]) kit.box('brick', x + w / 2 + s * 2.1, 7.7, z - 0.05, 1.4, 0.7, 0.3, dark);
    // The roof over the pavement, with its lights.
    const my = 3.05, mz = z + 1.0, mw = 5.3; kit.box('iron', x + w / 2, my, mz, mw, 0.52, 2.0, [0.16, 0.03, 0.03]); for (const y of [my - 0.27, my + 0.27]) kit.box('brass', x + w / 2, y, mz + 0.02, mw + 0.08, 0.05, 2.06, [0.7, 0.5, 0.18]);
    for (const s of [-1, 1]) kit.bar('iron', [x + w / 2 + s * 2.2, my + 0.3, mz + 0.7], [x + w / 2 + s * 2.2, 4.5, z + 0.05], 0.018, IRON);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(mw - 0.3, 0.36), new THREE.MeshBasicMaterial({ map: reel(), color: new THREE.Color(2.0, 1.75, 1.3) })); face.position.set(x + w / 2, my, mz + 1.006); root.add(face);
    const bulbs: THREE.Vector3[] = []; for (let a = 0; a < 13; a++) for (let b = 0; b < 5; b++) bulbs.push(new THREE.Vector3(x + w / 2 - mw / 2 + 0.25 + a * 0.4, my - 0.31, mz - 0.75 + b * 0.38)); for (let a = 0; a <= 26; a++) for (const y of [my - 0.21, my + 0.21]) bulbs.push(new THREE.Vector3(x + w / 2 - mw / 2 + 0.05 + a * 0.2, y, mz + 1.03));
    const star = (n: number, R: number, r: number): THREE.Vector3[] => Array.from({ length: n * 2 + 1 }, (_, k) => { const a = (k / (n * 2)) * Math.PI * 2 + Math.PI / 2, q = k % 2 ? r : R; return new THREE.Vector3(Math.cos(a) * q, Math.sin(a) * q, 0); });
    const bent = (p: THREE.Vector3[], r: number): THREE.BufferGeometry => { const c = new THREE.CurvePath<THREE.Vector3>(); for (let k = 0; k < p.length - 1; k++) c.add(new THREE.LineCurve3(p[k]!, p[k + 1]!)); return new THREE.TubeGeometry(c as unknown as THREE.Curve<THREE.Vector3>, p.length * 6, r, 7); };
    const cx = x + w / 2, tube = (g: THREE.BufferGeometry, c: THREE.Color, px: number, py: number, pz: number, at: number): void => { const m = new THREE.MeshBasicMaterial({ color: c, fog: false }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, air, party); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLife, uBeat, uParty;').replace('#include <opaque_fragment>', `{ float slow = step(${at.toFixed(1)}, mod(uLife * 1.1, 4.)), beat = .35 + .65 * exp(-fract(uBeat + ${(at * 0.25).toFixed(2)}) * 3.), buzz = .93 + .07 * sin(uLife * 311.); outgoingLight *= mix(.10 + .90 * slow, beat, uParty) * buzz; }\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => `neon${at}`; const o = new THREE.Mesh(g, m); o.position.set(px, py, pz); root.add(o); };
    // Three stars, one in the other, and a comet's tail: they light up from the inside out.
    tube(bent(star(5, 0.34, 0.14), 0.02), new THREE.Color(9, 6.4, 1.6), cx, 8.12, z + 0.2, 0.6); tube(bent(star(5, 0.58, 0.24), 0.021), new THREE.Color(9, 1.2, 3.6), cx, 8.12, z + 0.2, 1.3); tube(bent(star(5, 0.82, 0.34), 0.021), new THREE.Color(1.0, 5.2, 9), cx, 8.12, z + 0.2, 2.0);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) tube(bent([new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * (1.5 - k * 0.3), 0, 0)], 0.018), new THREE.Color(...([[1, 5.2, 9], [9, 1.2, 3.6], [9, 6.4, 1.6]] as Rgb[])[k]!), cx + s * 1.15, 7.98 + k * 0.14 - 0.36, z + 0.16, 2.6 - k * 0.6);
    const lights = new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 5.2, 2.4), fog: false }); lights.onBeforeCompile = (s) => { Object.assign(s.uniforms, air, party); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uLife, uBeat, uParty; varying float vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 lp = instanceMatrix[3].xyz; vOn = .30 + .70 * step(.45, fract(lp.x * 1.25 + lp.z * .9 - mix(uLife * 1.4, uBeat * .5, uParty)));'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOn;').replace('#include <opaque_fragment>', 'outgoingLight *= vOn;\n#include <opaque_fragment>'); };
    const all = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 9, 7), lights, bulbs.length); bulbs.forEach((b, i) => all.setMatrixAt(i, new THREE.Matrix4().setPosition(b))); all.computeBoundingSphere(); root.add(all);
    lamps.push({ x: cx - 1.3, y: 2.6, z: mz + 0.2, color: 0xffc27a, power: 11, reach: 7 }, { x: cx + 1.3, y: 2.6, z: mz + 0.2, color: 0xffc27a, power: 11, reach: 7 }, { x: cx, y: 7.9, z: z + 1.3, color: 0xff4f9a, power: 13, reach: 11, beat: 1 }, { x: cx, y: 4.0, z: mz + 2.0, color: 0x58c8ff, power: 7, reach: 9, beat: 0.5 });
    // Two posters in frames.
    for (const [k, s] of [-1, 1].entries()) { kit.box('brass', cx + s * 2.42, 1.62, z + 0.05, 0.98, 1.38, 0.08, [0.5, 0.36, 0.14]); const p = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.24), new THREE.MeshStandardMaterial({ map: poster(k), roughness: 0.25, emissiveMap: poster(k), emissive: 0xffffff, emissiveIntensity: 0.28 })); p.position.set(cx + s * 2.42, 1.62, z + 0.096); root.add(p); }
    for (let k = 0; k < 3; k++) kit.box('stone', cx, 0.05 + 0.0 * k, z + 0.3 + k * 0.0, 3.3, 0.16, 0.8, STONE, { b: 0.03 });
  }

  // ---- The inn ----
  { const x = 37.55, z = -7.5, green: Rgb = [0.06, 0.16, 0.09]; house(x, z, 6.4, 5.5, { color: PLASTER.cream, rise: 3.1, holes: [windowAt(x + 0.6, 1.0, z, 1.25, 1.3, { lit: 0.9, frame: [0.12, 0.07, 0.04] }), doorAt(x + 2.55, z, 1.15, 2.15, green), windowAt(x + 4.4, 1.0, z, 1.25, 1.3, { lit: 0.8, frame: [0.12, 0.07, 0.04], who: true }), ...[0.5, 2.0, 3.5, 5.0].map((q, k) => windowAt(x + q, 3.5, z, 0.85, 1.2, { lit: k === 2 ? 0.7 : 0, box: true, who: k === 1, shutters: k % 2 ? green : undefined })) as Hole[]] });
    timber(x, 2.8, z, 6.4, 2.65, [1.65, 3.2, 4.7]); for (const [a, b] of [[0.15, 0.48], [6.25, 5.92]] as const) brace([x + a, 3.0], [x + b, 5.25], z); chimney(x + 1.2, 7.2, z - 2, 1.7); lantern(x + 2.2, 2.3, z + 0.26); lantern(x + 4.05, 2.3, z + 0.26);
    // A sign in the shape of a jug.
    kit.bar('iron', [x + 3.1, 3.05, z], [x + 3.1, 3.12, z + 1.05], 0.018, IRON); kit.turned('brass', x + 3.1, 2.55, z + 0.7, [[0, 0], [0.15, 0], [0.17, 0.05], [0.14, 0.3], [0.16, 0.34], [0.12, 0.35], [0.1, 0.05], [0, 0.05]], [0.6, 0.42, 0.14]); kit.bar('iron', [x + 3.1, 2.9, z + 0.7], [x + 3.1, 3.1, z + 0.7], 0.007, IRON);
    // Lights on a string, out to the lamp and back.
    for (const [a, b] of [[[37.6, 4.0, -7.3], [41.2, 3.9, -3.2]], [[41.2, 3.9, -3.2], [44.3, 4.3, -7.0]]] as [Rgb, Rgb][]) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), at = (u: number): THREE.Vector3 => A.clone().lerp(B, u).add(new THREE.Vector3(0, -2.6 * u * (1 - u), 0)); kit.shape('iron', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => at(i / 11))), 40, 0.007, 4), IRON); for (let k = 1; k < 12; k++) { const p = at(k / 12); kit.bar('iron', [p.x, p.y, p.z], [p.x, p.y - 0.07, p.z], 0.012, IRON); glows.push([p.x, p.y - 0.1, p.z, 0.027]); } }
    kit.bar('iron', [41.2, 0, -3.2], [41.2, 3.95, -3.2], 0.035, IRON, 0.022); kit.turned('iron', 41.2, 0, -3.2, [[0.16, 0], [0.15, 0.06], [0.06, 0.14], [0.04, 0.3]], IRON, 16); lamps.push({ x: 40.0, y: 3.0, z: -4.6, color: 0xffb463, power: 10, reach: 8 }, { x: 42.8, y: 3.1, z: -5.0, color: 0xffb463, power: 8, reach: 7 });
    // The long table by the wall.
    kit.box('wood', x + 5.2, 0.86, z + 1.05, 1.7, 0.05, 0.62, [0.3, 0.18, 0.09]); for (const s of [-1, 1]) for (const q of [-1, 1]) kit.box('wood', x + 5.2 + s * 0.72, 0.5, z + 1.05 + q * 0.22, 0.07, 0.75, 0.07, WOOD); kit.box('wood', x + 5.2, 0.52, z + 1.62, 1.6, 0.045, 0.26, [0.3, 0.18, 0.09]); for (const s of [-1, 1]) kit.box('wood', x + 5.2 + s * 0.66, 0.31, z + 1.62, 0.06, 0.4, 0.22, WOOD);
    for (const q of [-0.5, 0.1, 0.55]) kit.turned('brass', x + 5.2 + q, 0.885, z + 1.05 + q * 0.2, [[0, 0], [0.05, 0], [0.055, 0.13], [0.047, 0.13], [0.043, 0.02], [0, 0.02]], [0.5, 0.42, 0.3], 14); }

  // ---- The gate ----
  { const x = 45.2, z = -6.6, warm: Rgb = [0.235, 0.215, 0.19]; const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(1.5, 0); s.lineTo(1.5, 2.3); s.absarc(3.1, 2.3, 1.6, Math.PI, 0, true); s.lineTo(4.7, 0); s.lineTo(6.2, 0); s.lineTo(6.2, 6.4); s.lineTo(0, 6.4); s.closePath();
    kit.shape('rubble', new THREE.ExtrudeGeometry(s, { depth: 1.7, bevelEnabled: false, curveSegments: 18 }), warm, new THREE.Matrix4().makeTranslation(x, 0, z - 1.7));
    for (let k = 0; k <= 14; k++) { const a = (k / 14) * Math.PI; kit.box('stone', x + 3.1 + Math.cos(a) * 1.78, 2.3 + Math.sin(a) * 1.78, z + 0.03, 0.4, 0.34, 0.16, SAND, { rz: a, b: 0.03 }); }
    for (let k = 0; k < 6; k++) kit.box('rubble', x + 0.55 + k * 1.05, 6.75, z - 0.2, 0.62, 0.75, 0.42, warm, { b: 0.03 }); kit.box('stone', x + 3.1, 6.36, z - 0.02, 6.3, 0.14, 0.34, SAND);
    for (const q of [-0.4, 6.6]) { kit.turned('rubble', x + q, 0, z - 0.8, [[1.62, 0], [1.5, 0.6], [1.42, 8.0], [1.6, 8.25], [1.6, 8.6]], warm, 48); kit.turned('wood', x + q, 8.6, z - 0.8, [[1.85, 0], [1.8, 0.1], [0.9, 1.9], [0.1, 3.6], [0, 3.7]], [0.13, 0.075, 0.055], 32); kit.turned('brass', x + q, 12.2, z - 0.8, [[0.03, 0], [0.09, 0.15], [0.03, 0.3], [0, 0.7]], [0.6, 0.42, 0.14], 12); }
    for (let k = 0; k < 9; k++) kit.bar('iron', [x + 1.7 + k * 0.35, 3.0, z - 0.9], [x + 1.7 + k * 0.35, 4.3, z - 0.9], 0.028, IRON, 0.012); kit.box('iron', x + 3.1, 3.3, z - 0.9, 3.2, 0.06, 0.03, IRON);
    lantern(x + 0.75, 2.6, z + 0.26); lantern(x + 5.45, 2.6, z + 0.26); lamps.push({ x: x + 3.1, y: 2.6, z: z - 5, color: 0xffa050, power: 16, reach: 9 }); kit.wall('rubble', 52.5, 0, z - 0.6, 14, 4.2, [], warm);
    kit.wall('rubble', x - 6, 0, z - 12, 18, 3.6, [], [0.3, 0.28, 0.25]); }
  // More roofs behind.
  for (const [x, z, w, h, c] of [[33, -17, 6, 6.8, PLASTER.ochre], [40, -18.5, 7, 6.2, PLASTER.rose]] as [number, number, number, number, Rgb][]) house(x, z, w, h, { color: c, rise: 2.9, holes: [windowAt(x + w * 0.2, h - 1.6, z, 0.9, 1.1, { lit: 0.8 }), windowAt(x + w * 0.64, h - 1.6, z, 0.9, 1.1, { lit: 0 })] });
  // The fountain's stone: the water is a dancer and lives elsewhere.
  { const { x, z } = WELL; kit.turned('dressed', x, 0, z, [[1.72, 0], [1.72, 0.12], [1.55, 0.13], [1.5, 0.16], [1.46, 0.5], [1.56, 0.56], [1.56, 0.64], [1.28, 0.64], [1.28, 0.2], [0, 0.2]], SAND, 8); kit.turned('dressed', x, 0.2, z, [[0.42, 0], [0.4, 0.2], [0.2, 0.32], [0.17, 0.75], [0.26, 0.86], [0.72, 1.02], [0.78, 1.1], [0.7, 1.1], [0.3, 0.98], [0, 0.96]], SAND, 28); }
  void panes; void t.barrel; void t.bush;
};

const canvas = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
/** What plays tonight, told in pictures: a cow, a saucer, a moon. */
const reel = (): THREE.CanvasTexture => canvas(1280, 92, (g) => { g.fillStyle = '#ffe7b0'; g.fillRect(0, 0, 1280, 92); g.fillStyle = '#23130b'; for (let k = 0; k < 7; k++) { const x = 95 + k * 182; if (k % 3 === 0) { g.beginPath(); g.ellipse(x, 48, 52, 13, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(x, 38, 24, 20, 0, Math.PI, 0); g.fill(); } else if (k % 3 === 1) { g.beginPath(); g.arc(x, 46, 28, 0.6, 5.0); g.arc(x + 15, 40, 24, 4.6, 0.95, true); g.fill(); } else { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 13 : 32; g.lineTo(x + Math.cos(a) * r, 47 + Math.sin(a) * r); } g.fill(); } } });
const poster = (k: number): THREE.CanvasTexture => canvas(420, 620, (g) => {
  const sky_ = g.createLinearGradient(0, 0, 0, 620); (k ? ['#2a0d3f', '#c2375a', '#f6a24a'] : ['#06222e', '#1c7a74', '#e8d58a']).forEach((c, i) => sky_.addColorStop(i / 2, c)); g.fillStyle = sky_; g.fillRect(0, 0, 420, 620);
  if (k) { g.fillStyle = '#ffd98c'; g.beginPath(); g.arc(210, 330, 120, 0, 7); g.fill(); g.fillStyle = '#240a1c'; g.beginPath(); g.moveTo(0, 470); g.quadraticCurveTo(140, 400, 260, 470); g.quadraticCurveTo(340, 510, 420, 450); g.lineTo(420, 620); g.lineTo(0, 620); g.fill(); g.beginPath(); g.ellipse(212, 392, 40, 24, -0.2, 0, 7); g.fill(); for (const q of [-28, -12, 14, 28]) g.fillRect(208 + q, 400, 8, 66); g.beginPath(); g.ellipse(256, 366, 17, 12, 0.6, 0, 7); g.fill(); }
  else { const beam = g.createLinearGradient(0, 200, 0, 560); beam.addColorStop(0, 'rgba(255,250,200,.95)'); beam.addColorStop(1, 'rgba(255,250,200,.12)'); g.fillStyle = beam; g.beginPath(); g.moveTo(180, 205); g.lineTo(240, 205); g.lineTo(350, 560); g.lineTo(70, 560); g.fill(); g.fillStyle = '#0a1418'; g.beginPath(); g.ellipse(210, 190, 140, 30, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(210, 172, 62, 48, 0, Math.PI, 0); g.fill(); g.fillStyle = '#ffd35a'; for (let i = -2; i <= 2; i++) { g.beginPath(); g.arc(210 + i * 48, 192, 7, 0, 7); g.fill(); } g.fillStyle = '#0a1418'; g.beginPath(); g.arc(210, 420, 19, 0, 7); g.fill(); g.fillRect(200, 436, 20, 62); g.save(); g.translate(210, 455); for (const a of [-0.9, 0.7]) { g.save(); g.rotate(a); g.fillRect(-5, -58, 10, 60); g.restore(); } g.restore(); g.fillRect(196, 490, 11, 56); g.save(); g.translate(214, 492); g.rotate(-0.7); g.fillRect(-5, 0, 11, 54); g.restore(); g.fillRect(0, 556, 420, 64); }
  g.strokeStyle = 'rgba(255,240,200,.75)'; g.lineWidth = 9; g.strokeRect(14, 14, 392, 592);
});
