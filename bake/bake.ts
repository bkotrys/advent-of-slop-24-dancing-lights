// Makes public/a/band.mp3 and public/a/shapes.bin, which the page only plays back. `pnpm bake`; needs ffmpeg.
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { beast } from '../src/beasts';
import { actor } from '../src/people';
import { tape } from '../src/sdf';
import { Car, gnomes, toilets } from '../src/things';
import { Ufo } from '../src/ufo';
import { LOOP, RATE, play } from './band';

import { props } from './props';

const out = 'public/a', parts = new Set(process.argv.slice(2)), all = parts.size === 0;
if (all || parts.has('shapes')) {
  tape.recording = true;
  for (const who of ['police', 'cook', 'grandma', 'thief', 'straw', 'statue'] as const) actor(who);
  beast('cow'); beast('sheep'); gnomes(); toilets(); new Car([0, 0, 0], 0, [0, 0, 0], { x: 0, y: 0, z: 0, color: 0, power: 0, reach: 0 }); new Ufo(true);
  const head: Record<string, { n: number; i: number; min: number[]; size: number[] }> = {}, chunks: Uint8Array[] = [];
  for (const [name, s] of tape.shapes) {
    const n = s.position.length / 3, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    s.position.forEach((v, k) => { min[k % 3] = Math.min(min[k % 3]!, v); max[k % 3] = Math.max(max[k % 3]!, v); });
    const size = min.map((m, k) => max[k]! - m || 1), position = Uint16Array.from(s.position, (v, k) => Math.round(((v - min[k % 3]!) / size[k % 3]!) * 65535)), normal = new Int8Array(n * 3);
    for (let v = 0; v < n; v++) { const l = Math.hypot(s.normal[v * 3]!, s.normal[v * 3 + 1]!, s.normal[v * 3 + 2]!) || 1; for (let k = 0; k < 3; k++) normal[v * 3 + k] = Math.round((s.normal[v * 3 + k]! / l) * 127); }
    const color = Uint8Array.from(s.color, (v) => Math.round(Math.sqrt(Math.min(1, Math.max(0, v))) * 255));
    // Neighbours in the list are neighbours in number, so the differences pack well.
    const index = Int32Array.from(s.index, (v, k) => v - (k ? s.index[k - 1]! : 0));
    head[name] = { n, i: index.length, min, size };
    for (const a of [position, normal, color, index]) chunks.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  }
  const json = new TextEncoder().encode(JSON.stringify(head)), packed = gzipSync(Buffer.concat([new Uint8Array(new Uint32Array([json.length]).buffer), json, ...chunks]), { level: 9 });
  writeFileSync(`${out}/shapes.bin`, packed);
  console.log('shapes', Object.keys(head).length, (packed.length / 1e6).toFixed(2), 'MB');
}
// The scans come from polyhaven.com and are not in the repository: SCANS says where they are.
if (parts.has('props')) props(process.env.SCANS ?? '../scans', out);
if (all || parts.has('band')) {
  const { stems, noises } = play(), gap = Math.floor(0.1 * RATE), places: Record<string, [number, number]> = {}, list: Float32Array[] = [];
  let at = 0;
  const put = (d: Float32Array): void => { list.push(d); at += d.length; };
  put(new Float32Array(gap));
  // Each loop is written a little longer at both ends, so that it can be cut anywhere near its seam.
  for (const [name, d] of Object.entries(stems)) { put(d.slice(LOOP - gap)); places[name] = [at, d.length]; put(d); put(d.slice(0, gap)); put(new Float32Array(gap)); }
  for (const [name, d] of Object.entries(noises)) { places[name] = [at, d.length]; put(d); put(new Float32Array(gap)); }
  const whole = new Float32Array(at); let k = 0; for (const d of list) { whole.set(d, k); k += d.length; }
  const raw = `${process.env.TMPDIR ?? '/tmp'}/band.f32`; writeFileSync(raw, new Uint8Array(whole.buffer));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', raw, '-c:a', 'libmp3lame', '-b:a', '80k', `${out}/band.mp3`]);
  rmSync(raw); writeFileSync('src/band.json', JSON.stringify(places));
  console.log('band', Object.keys(places).length, (at / RATE).toFixed(1), 's');
}
