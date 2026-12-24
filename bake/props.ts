import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';

type Gltf = { nodes: { mesh?: number; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; children?: number[] }[]; meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[]; accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean }[]; bufferViews: { byteOffset?: number; byteStride?: number }[]; buffers: { uri: string }[]; materials: { name: string }[]; scenes: { nodes: number[] }[] };

/** Scanned plants and things, in one file: positions in 16 bits, normals in 8. */
export const props = (from: string, to: string): void => {
  const want: [name: string, folder: string, take: (mesh: string, i: number, material: string) => string | null][] = [
    ['shrub', 'shrub_02', (_m, i) => String(i)], ['nettle', 'shrub_03', (_m, i) => String(i)], ['tuft', 'grass_medium_02', (_m, i) => String(i)], ['weed', 'dandelion_01', (_m, i) => (i > 1 ? String(i - 2) : null)],
    ['gazania', 'flower_gazania', (_m, i) => String(i)], ['lantern', 'street_lamp_02', (_m, _i, k) => (k.endsWith('glass') ? 'glass' : k.endsWith('bulb') ? 'bulb' : '')], ['barrel', 'wine_barrel_01', () => ''], ['pot', 'planter_pot_clay', () => ''], ['bench', 'painted_wooden_bench', () => ''],
  ];
  const heaps = new Map<string, { p: number[]; n: number[]; t: number[]; i: number[] }>();
  for (const [name, folder, take] of want) {
    const g = JSON.parse(readFileSync(`${from}/${folder}/${folder}.gltf`, 'utf8')) as Gltf, bytes = readFileSync(`${from}/${folder}/${g.buffers[0]!.uri}`);
    const read = (k: number): number[] => {
      const a = g.accessors[k]!, v = g.bufferViews[a.bufferView]!, wide = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type]!, size = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType]!, step = v.byteStride ?? wide * size, start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), out: number[] = [];
      for (let i = 0; i < a.count; i++) for (let c = 0; c < wide; c++) { const at = start + i * step + c * size; out.push(a.componentType === 5126 ? bytes.readFloatLE(at) : a.componentType === 5125 ? bytes.readUInt32LE(at) : a.componentType === 5123 ? bytes.readUInt16LE(at) : bytes[at]!); }
      return out;
    };
    const visit = (k: number, up: THREE.Matrix4): void => {
      const o = g.nodes[k]!, m = up.clone().multiply(o.matrix ? new THREE.Matrix4().fromArray(o.matrix) : new THREE.Matrix4().compose(new THREE.Vector3(...((o.translation ?? [0, 0, 0]) as [number, number, number])), new THREE.Quaternion(...((o.rotation ?? [0, 0, 0, 1]) as [number, number, number, number])), new THREE.Vector3(...((o.scale ?? [1, 1, 1]) as [number, number, number]))));
      // Plants stand apart from each other in the file: each is brought back to the middle.
      if (o.mesh !== undefined) for (const q of g.meshes[o.mesh]!.primitives) {
        const own = take(g.meshes[o.mesh]!.name, o.mesh, g.materials[q.material]!.name); if (own === null) continue;
        const alone = /^\d+$/.test(own), at = alone ? m.clone().setPosition(0, 0, 0) : m, turn = new THREE.Matrix3().getNormalMatrix(at), key = own ? `${name}.${own}` : name, h = heaps.get(key) ?? { p: [], n: [], t: [], i: [] }, base = h.p.length / 3, v = new THREE.Vector3(); heaps.set(key, h);
        const p = read(q.attributes.POSITION!), n = read(q.attributes.NORMAL!), t = read(q.attributes.TEXCOORD_0!);
        for (let i = 0; i < p.length; i += 3) { v.set(p[i]!, p[i + 1]!, p[i + 2]!).applyMatrix4(at); h.p.push(v.x, v.y, v.z); v.set(n[i]!, n[i + 1]!, n[i + 2]!).applyMatrix3(turn).normalize(); h.n.push(v.x, v.y, v.z); }
        for (const x of t) h.t.push(x); for (const x of read(q.indices)) h.i.push(base + x);
      }
      for (const c of o.children ?? []) visit(c, m);
    };
    for (const k of g.scenes[0]!.nodes) visit(k, new THREE.Matrix4());
  }
  const head: Record<string, { n: number; i: number; lo: number[]; hi: number[]; ta: number; tb: number }> = {}, parts: Uint8Array[] = [];
  const push = (a: ArrayBufferView): void => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); parts.push(b); if (b.length % 4) parts.push(new Uint8Array(4 - (b.length % 4))); };
  for (const [key, h] of heaps) {
    const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; h.p.forEach((x, k) => { lo[k % 3] = Math.min(lo[k % 3]!, x); hi[k % 3] = Math.max(hi[k % 3]!, x); });
    let ta = 9e9, tb = -9e9; for (const x of h.t) { ta = Math.min(ta, x); tb = Math.max(tb, x); }
    head[key] = { n: h.p.length / 3, i: h.i.length, lo, hi, ta, tb };
    push(Uint16Array.from(h.p, (x, k) => Math.round(((x - lo[k % 3]!) / (hi[k % 3]! - lo[k % 3]! || 1)) * 65535))); push(Int8Array.from(h.n, (x) => Math.round(x * 127))); push(Uint16Array.from(h.t, (x) => Math.round(((x - ta) / (tb - ta)) * 65535))); push(h.p.length / 3 > 65535 ? Uint32Array.from(h.i) : Uint16Array.from(h.i));
  }
  const text = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - (text.length % 4)) % 4, 32), size = Buffer.alloc(4); size.writeUInt32LE(text.length + pad.length);
  writeFileSync(`${to}/props.bin`, Buffer.concat([size, text, pad, ...parts]));
  for (const [k, v] of Object.entries(head)) console.log(k, v.i / 3, v.lo.map((x) => x.toFixed(2)).join(' '), '|', v.hi.map((x) => x.toFixed(2)).join(' '), 'uv', v.ta.toFixed(2), v.tb.toFixed(2));

  // The roof, tile by tile: columns stand between dark gaps, and in every column a tile ends where its lower edge throws a shade.
  const N = 1024, grey = (file: string, channel: string): Uint8Array => execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${N}:${N},format=gbrp,extractplanes=${channel}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 26 });
  const shade = grey(`${from}/clay_roof_tiles_02/arm.jpg`, 'r'), up = grey(`${from}/clay_roof_tiles_02/nor_gl.jpg`, 'g');
  const at = (x: number, y: number): number => ((y + N) % N) * N + ((x + N) % N), wide = Array.from({ length: N }, (_, x) => { let s = 0; for (let y = 0; y < N; y++) for (let k = -2; k <= 2; k++) s += shade[at(x + k, y)]!; return s / N / 5; });
  const gaps: number[] = []; for (let x = 0; x < N; x++) if (Array.from({ length: 33 }, (_, k) => wide[(x + k - 16 + N) % N]!).every((v) => v >= wide[x]!) && (!gaps.length || x - gaps.at(-1)! > 20)) gaps.push(x);
  const rects: number[][] = [];
  gaps.forEach((a, c) => { const b = gaps[c + 1] ?? gaps[0]! + N, w = b - a; if (w < 28 || w > 62) return;
    const row = Array.from({ length: N }, (_, y) => { let s = 0; for (let x = a + Math.round(w * 0.3); x < b - w * 0.3; x++) for (let k = -1; k <= 1; k++) s += up[at(x, y + k)]! - 0.6 * shade[at(x, y + k)]!; return s / (w * 0.4) / 3; }), mean = row.reduce((s, v) => s + v, 0) / N;
    const ends: number[] = []; for (let y = 0; y < N; y++) { let low = true; for (let k = -18; k <= 18; k++) if (row[(y + k + N) % N]! < row[y]!) low = false; if (low && row[y]! < mean - 9) ends.push(y); }
    ends.forEach((y, k) => { const z = ends[k + 1] ?? ends[0]! + N, h = z - y; if (h > 40 && h < 130) rects.push([(a + 3) / N, (y + 4) / N, (w - 6) / N, (h - 6) / N].map((v) => Math.round(v * 1e4) / 1e4)); }); });
  console.log('columns', gaps.length, 'tiles', rects.length);
  writeFileSync(new URL('../src/tiles.json', `file://${process.cwd()}/bake/`), JSON.stringify(rects));
};
