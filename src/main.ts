import './style.css';
import './light';
import * as THREE from 'three';
import type { Glow } from './air';
import { beast } from './beasts';
import type { Dancer, Part, Scene } from './dance';
import { Townsman } from './dance';
import { props } from './clad';
import { Reflection, ground } from './ground';
import { plenty, thin } from './hair';
import { Ball, Dust } from './party';
import { actor } from './people';
import { Hud } from './hud';
import { Lens } from './post';
import { clamp, step } from './rig';
import { air, recall, scans } from './sdf';
import { MOON, sky } from './sky';
import { Sound } from './sound';
import { WELL } from './quarter';
import { Car, Post, bins, gnomes, toilets } from './things';
import { party, town } from './town';
import { Ufo } from './ufo';
import { Fountain } from './water';

const place = document.querySelector<HTMLElement>('#app')!;
plenty.k = 0.65;
const strong = !matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.info.autoReset = false;
place.append(renderer.domElement);

const loader = new THREE.TextureLoader(), picture = (file: string, color: boolean): Promise<THREE.Texture> => loader.loadAsync(`./a/${file}.jpg`).then((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (color) t.colorSpace = THREE.SRGBColorSpace; return t; });
const scan = async (name: string, d: string, n: string): Promise<void> => { const [a, b] = await Promise.all([picture(d, true), picture(n, false)]); scans[name] = { d: a, n: b }; };
const sound = new Sound(), hud = new Hud(place);
void sound.learn().catch(() => {});
// Scans of real walls, tiles, stones, bark and leaves. The names are the files.
const SCANS = 'smooth worn brick redbrick rubble boards iron sheet roof cobble soil limb leaf fir shrub nettle tuft weed gazania lantern barrel pot bench tweed'.split(' ');
await Promise.all([recall('./a/shapes.bin'), props('./a/props.bin'), ...SCANS.map((n) => scan(n, `${n}_d`, `${n}_n`)), scan('linen', 'rough_linen_d', 'tweed_n')]);

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.3, 260);
const night = sky(), here = town(strong, renderer), ufo = new Ufo(strong), reflection = new Reflection(strong ? 1024 : 512);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(150, 56).rotateX(-Math.PI / 2).translate(14, 0, -15), ground(reflection));
floor.receiveShadow = true;
scene.add(night, here.root, ufo.root, ufo.beam.target, floor);

// The moon that lights the street stands high on the left and rakes across the fronts of the houses, so that every
// crack in them shows; the one in the sky, behind the roofs, draws everybody's edge.
const moon = new THREE.DirectionalLight(0xaac2ee, 2.9), rim = new THREE.DirectionalLight(0xa9c6ff, 1.5), fill = new THREE.DirectionalLight(0xc3cbe0, 0.32);
moon.castShadow = true; moon.shadow.autoUpdate = false;
moon.shadow.mapSize.setScalar(strong ? 3072 : 1536);
moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.03; moon.shadow.radius = 2.6; moon.shadow.intensity = 0.94;
Object.assign(moon.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, near: 1, far: 70 });
fill.position.set(3, 5, 12); rim.position.copy(MOON).multiplyScalar(30).setY(16);
scene.add(moon, moon.target, rim, fill, new THREE.HemisphereLight(0x50679a, 0x2a2018, 0.95));

const glows: Glow[] = [];
const lamp = (x: number, y: number, z: number, color: number, power: number, reach = 9): THREE.PointLight => {
  const l = new THREE.PointLight(color, power, reach, 1.7);
  l.position.set(x, y, z);
  scene.add(l);
  glows.push({ at: l.position, color: new THREE.Vector3(l.color.r, l.color.g, l.color.b).multiplyScalar(power * 0.09) });
  return l;
};
const posts = [-3.35, 4.35].map((x) => { const l = lamp(x, 3.2, -4.2, 0xffc184, 14, 10); return new Post([x, 0, -4.35], l, glows.at(-1)!.color); });
here.lamps.push({ x: 7.8, y: 2.5, z: -8.0, color: 0xe9f6ff, power: 5, reach: 5 });
// There are more lamps in this town than a graphics card can carry: the nearest ones are real, and change hands in the dark.
const pool8 = Array.from({ length: strong ? 7 : 4 }, () => lamp(0, -50, 0, 0xffffff, 0, 9)), hue = new THREE.Color();
const light = (eye: number, beat: number, all: number): void => {
  const near = here.lamps.map((l) => ({ l, d: Math.abs(l.x - eye) + Math.max(0, -l.z - 9) * 0.25 })).sort((a, b) => a.d - b.d), last = near[pool8.length]?.d ?? 99;
  pool8.forEach((p, i) => { const q = near[i]; if (!q) return; const w = clamp((last - q.d) / 2.2) * clamp((15 - q.d) / 3) * (q.l.beat ? 1 - all * 0.65 + all * 1.1 * Math.exp(-((beat + q.l.beat) % 1) * 3) : 1); p.position.set(q.l.x, q.l.y, q.l.z); p.color.copy(hue.set(q.l.color)); p.distance = q.l.reach; p.intensity = q.l.power * w; glows[i + 2]!.color.set(hue.r, hue.g, hue.b).multiplyScalar(q.l.power * w * 0.075); });
};

// ---- The town, asleep ----
const one = beast('sheep');
const flock = [-12.75, -12.0, -11.25].map((x, i) => new Townsman('sheep', i ? beast('sheep') : one, { at: [x, 0, -2.6 - 0.15 * (i % 2)], yaw: [0.7, -0.4, -0.9][i]!, party: [-6.0 + i * 0.75, 0, -1.4], part: 'sheep' }));
const own = (color: number, reach: number, x = 0, y = -9, z = 0): (typeof here.lamps)[number] => { const l = { x, y, z, color, power: 0, reach }; here.lamps.push(l); return l; };
const cast: Dancer[] = [
  new Townsman('straw', actor('straw'), { at: [-18.9, 0.12, -2.6], party: [5.5, 0, -0.9], part: 'banjo' }), new Townsman('cow', beast('cow'), { at: [-15.6, 0, -2.2], yaw: 0.75, party: [-3.0, 0, -1.5], part: 'bass' }), ...flock,
  gnomes(), new Townsman('grandma', actor('grandma'), { at: [-6.15, 0, -2.4], yaw: 0.25, party: [-1.15, 0, 0.85], part: 'accordion' }), ...posts,
  new Townsman('statue', actor('statue'), { at: [0.2, 1.43, -2.75], floor: [0.2, 0, -0.75], part: 'tuba' }), new Townsman('police', actor('police'), { at: [3.0, 0, -2.6], yaw: -0.3, party: [2.75, 0, -0.5], part: 'brass' }),
  toilets(), bins(), new Townsman('thief', actor('thief'), { at: [14.9, 0, -4.0], party: [4.15, 0, -0.2], part: 'strings' }),
  new Car([24.3, 0, -3.1], -0.42, [9.5, 0, -0.9], own(0xffd9a0, 9)), new Fountain(WELL, own(0x35d6ff, 7, WELL.x, 1.5, WELL.z + 0.9)), new Townsman('cook', actor('cook'), { at: [39.6, 0, -4.6], yaw: 0.2, party: [6.6, 0, 0.35], part: 'clarinet' }),
];
for (const c of cast) scene.add(c.root);
{ // The pole that held the scarecrow up.
  const m = new THREE.MeshStandardMaterial({ color: 0x3b2918, roughness: 0.95 }), a = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.75, 8), m), b = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.5, 8), m);
  a.position.set(-18.9, 0.87, -2.8); b.position.set(-18.9, 1.5, -2.8); b.rotation.z = Math.PI / 2; for (const o of [a, b]) { o.castShadow = o.receiveShadow = true; scene.add(o); }
}

const lens = new Lens(renderer, scene, camera, strong, ufo.beam, ufo.gobo.target.texture, glows);
const spot = { map: { value: ufo.gobo.target.texture as THREE.Texture }, matrix: { value: ufo.beam.shadow.matrix }, power: { value: 0 } };
const dust = new Dust(160, spot), ball = new Ball(here.panes.list.filter((p) => p.y < 7).map((p) => new THREE.Vector3(p.x, p.y, -6.8)));
scene.add(dust.points, ball.group);

// ---- You ----
const tune = { power: 29, beam: 0.055, high: 5.1, exposure: 1.3 };
const pool = new THREE.Vector3(-6, 0, -6), aim = new THREE.Vector3(-15.6, 0, -2.0), eye = new THREE.Vector3(innerWidth < innerHeight ? -14.6 : -13.6, 3.0, 10.4), point = new THREE.Vector2(0, 0), ray = new THREE.Raycaster();
let since = 0, life = 0, clock = 0, hold = 0, pressed = false, held = 0, calm = 0, yours = false, near_ = false, close = 0, finale = -1, focus = 12, kick = 0, on = 0;
const keys = new Set<string>();
ufo.root.position.set(6, 15, -22);

const move = (e: PointerEvent): void => { const x = (e.clientX / innerWidth) * 2 - 1, y = 1 - (e.clientY / innerHeight) * 2; if (Math.hypot(x - point.x, y - point.y) > 0.02) calm = 0; point.set(x, y); yours = near_ = true; };
const el = renderer.domElement;
el.addEventListener('pointermove', move);
el.addEventListener('pointerdown', (e) => { move(e); pressed = true; held = calm = 0; el.setPointerCapture?.(e.pointerId); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(n, (e) => { pressed = false; if (e.pointerType !== 'mouse') near_ = false; });
el.addEventListener('pointerleave', () => { near_ = false; });
el.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) { keys.add(e.code); e.preventDefault(); yours = near_ = true; } });
addEventListener('keyup', (e) => keys.delete(e.code));
hud.onSound = (on) => { if (on) void sound.ctx.resume(); sound.mute(!on); };
for (const n of ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const) addEventListener(n, () => { if (!sound.awake) void sound.ctx.resume(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) void sound.ctx.suspend(); else if (sound.ready) void sound.ctx.resume(); });
addEventListener('blur', () => { keys.clear(); pressed = false; });

const said: string[] = [];
const world: Scene = { t: 0, beat: 0, pool, radius: 1.45, hold: 0, all: 0, ship: ufo.root.position, say: (what, at, o) => { said.push(what); if (said.length > 40) said.shift(); sound.say(what, at, camera.position.x, o); }, puff: (at, n) => dust.puff(at, n) };
const dev = { aim: null as number[] | null, eye: null as number[] | null, open: false };

const before = new THREE.Vector3(); let tick = 0;
const frame = (dt: number): void => {
  const was = since; hud.tell(sound.awake); const open = hud.open || dev.open; if (open) since += dt;
  life += dt; clock += dt; world.t = life;
  // The dancers keep the time of the music, when there is any.
  sound.begin(clock); const heard = sound.clock(); if (heard !== null) { const late = heard - clock; clock += Math.abs(late) > 0.25 ? late : late * Math.min(1, dt * 4); }
  world.beat = clock * 2; air.uLife.value = life; party.uBeat.value = world.beat;
  // Where the light falls: at the height of a chest, so that you point at people and not at their feet.
  on += clamp((open ? clamp((since - 1.5) / 0.5) : 0) - on, -dt * 4, dt * 4);
  if (keys.size) { point.x = clamp(point.x + ((keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0)) * dt * 1.3, -0.95, 0.95); point.y = clamp(point.y + ((keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0)) * dt * 1.3, -0.95, 0.6); }
  let demo = false;
  if (yours) {
    ray.setFromCamera(point, camera);
    const { origin: o, direction: d } = ray.ray; let k = d.y < -0.001 ? (0.8 - o.y) / d.y : 99;
    k = Math.min(k, (-6.2 - o.z) / d.z);
    aim.set(o.x + d.x * k, 0, clamp(o.z + d.z * k, -6.2, 2.6));
    // Who points at somebody means them, and not the ground behind them.
    let near = 1.9, whom: Dancer | null = null, hit = 0;
    for (const c of cast) { const t = (c.spot.z - o.z) / d.z, x = o.x + d.x * t, y = o.y + d.y * t - c.spot.y, off = Math.abs(x - c.spot.x) + Math.max(0, y - 2.7) + Math.max(0, -0.5 - y); if (off < near) { near = off; whom = c; hit = x; } }
    if (whom) { const w = step(1.9, 1.1, near); aim.x += (whom.spot.x + (hit - whom.spot.x) * 0.55 - aim.x) * w; aim.z += (Math.max(-6, whom.spot.z) + 0.1 - aim.z) * w; }
  }
  else if (since > 3 && open && finale < 0) {
    // Nobody there: the light finds its own way from one sleeper to the next.
    const next = cast.filter((c) => !c.hooked).sort((a, b) => Math.abs(a.spot.x - aim.x) - Math.abs(b.spot.x - aim.x))[0]; if (next && Math.abs(next.spot.x - aim.x) > 0.02) { aim.x += clamp(next.spot.x - aim.x, -dt * 3.2, dt * 3.2); aim.z += (clamp(next.spot.z, -6, 0) + 0.2 - aim.z) * dt * 2; }
    // And shows once, on everybody, what else it can do.
    demo = !!next && next.soaked > 3.2 && next.soaked < 4.9; eye.x += (aim.x - eye.x) * (1 - Math.exp(-dt * 1.3));
  }
  if (dev.aim) aim.set(dev.aim[0]!, 0, dev.aim[1]!);
  pool.lerp(aim, 1 - Math.exp(-dt * (since < 3 ? 2.2 : 11)));
  held = pressed ? held + dt : 0; calm += dt;
  const lift = (pressed && (strong || (held > 0.45 && calm > 0.3))) || keys.has('Space') || demo ? 1 : 0;
  hold += (lift * on - hold) * (1 - Math.exp(-dt * 7)); world.hold = hold;
  world.radius = on > 0.5 ? 1.42 : -9;

  // Everybody.
  let busy = 0, awake = 0;
  for (const c of cast) { const far = Math.abs(c.spot.x - camera.position.x) > 11 && world.all === 0; c.root.visible = !far; if (!far || c.on > 0.02) c.update(dt, world); if (c.on > 0.5 && Math.abs(c.spot.x - pool.x) < 2.6) busy = 1; if (c.hooked) awake++; }
  const slept = here.panes.list.filter((p) => p.lit === 0); slept.forEach((p) => { const near = cast.some((c) => c.hooked && Math.abs(c.spot.x - p.x) < 3.4); p.awake = near || world.all > 0 ? 1 : 0; });
  if (awake === cast.length && finale < 0) finale = 0;
  if (finale >= 0 && open) finale += dt;
  world.all = finale >= 0 ? 1 : 0; party.uParty.value = Math.max(clamp(awake / cast.length * 1.4 - 0.2), world.all);
  const parts = new Map<Part, { on: number; x: number; near: number }>();
  for (const c of cast) { const was = parts.get(c.part), near = 1 / (1 + (Math.abs(c.spot.x - camera.position.x) / 9) ** 2); if (!was || c.on * near > was.on * was.near) parts.set(c.part, { on: c.on, x: c.spot.x, near }); }
  const speed = ufo.root.position.distanceTo(before) / Math.max(dt, 0.004); before.copy(ufo.root.position);
  sound.update(parts, { ship: ufo.root.position.x, open: open ? clamp(since / 2) : 0, x: camera.position.x, hold, speed, power: 1, all: world.all, hush: finale >= 0 ? step(0, 0.2, finale) * step(2.6, 2.4, finale) : 0 });
  if (was < 1.5 && since >= 1.5) world.say('lamp', ufo.root.position, { vol: 0.7 });
  if (was < 0.05 && since >= 0.05) world.say('swoosh', ufo.root.position, { vol: 0.6 });
  if (finale >= 0 && finale - dt < 1.4 && finale >= 1.4) world.say('tinkle', ball.at, { vol: 0.6 });
  if (finale >= 0 && finale - dt < 10.4 && finale >= 10.4) world.say('cheer', camera.position, { vol: 0.8 });
  const built = finale < 0 ? 0 : clamp((finale - 1.5) / 9); ball.update(dt, life, built);
  lens.air.ball.set(ball.at.x, ball.at.y, ball.at.z, built > 0.93 ? 0.001 + ball.turn : 0);
  const dance = finale < 0 ? 0 : step(11, 13, finale) * step(34, 31, finale), show = finale < 0 ? 0 : step(0.2, 3.4, finale) * step(34, 31, finale);

  // The camera goes with you, and comes closer when something is going on.
  const edge = strong ? 0.5 : 0.3, over = Math.abs(point.x) - edge;
  if (yours && near_ && over > 0 && !dev.eye) eye.x += Math.sign(point.x) * Math.min(1, over / (1 - edge)) ** 1.3 * dt * 10 * (1 - show);
  eye.x += (1.7 - eye.x) * show * (1 - Math.exp(-dt * 1.5));
  eye.x = clamp(eye.x, -18.5, 40.5); light(eye.x, world.beat, party.uParty.value); here.sails.rotation.z -= dt * (0.16 + 1.1 * party.uParty.value);
  close += (busy * (1 - show) - close) * (1 - Math.exp(-dt * (busy ? 0.9 : 1.6)));
  const tall = camera.aspect < 1 ? 1.12 : 1, beat = Math.exp(-(world.beat % 1) * 6); kick += ((busy ? 1 : 0) * beat - kick) * Math.min(1, dt * 30);
  camera.position.set(eye.x + 0.06 * Math.sin(life * 0.5), eye.y - 0.42 * close + 0.55 * show + 0.04 * Math.sin(life * 0.7), eye.z * tall - 2.1 * close + 2.2 * show);
  if (dev.eye) camera.position.set(dev.eye[0]!, dev.eye[1]!, dev.eye[2]!);
  camera.lookAt(camera.position.x + (dev.eye ? 0 : 0.35 * clamp(point.x, -1, 1) * (yours ? 1 : 0)), camera.position.y - (dev.eye ? 0 : 0.14 + 0.1 * close - 0.12 * show), -4);
  camera.rotation.z += 0.004 * Math.sin(life * 0.4); camera.updateMatrixWorld();

  if (since > 0) ufo.update(dt, life, world.beat, pool, { power: tune.power * on * (1 + 0.55 * hold) * (1 - 0.75 * dance), hold, high: tune.high - 1.12 * close + 0.5 * hold, dance, aside: finale < 0 ? 0 : step(1, 4, finale) * step(34, 31, finale) });
  spot.power.value = ufo.beam.intensity; dust.mid.value.set(pool.x, 0, pool.z + 0.8); dust.update(dt);
  party.uPool.value.set(pool.x, pool.z, 1.6, on * (0.55 + 0.4 * hold));
  moon.target.position.set(camera.position.x, 0, -4); moon.position.copy(moon.target.position).add(new THREE.Vector3(-0.66, 0.78, 0.5).normalize().multiplyScalar(34));
  fill.intensity = 0.32 + 0.7 * built; here.panes.update(dt);
  focus += (THREE.MathUtils.lerp(Math.hypot(camera.position.z - (pool.z + 0.2), camera.position.x - pool.x), camera.position.z + 0.6, show) * on + (camera.position.z + 1.8) * (1 - on) - focus) * (1 - Math.exp(-dt * 5));
  scene.updateMatrixWorld();
  ufo.gobo.render(renderer);
  // The moon's shadows and the wet street are drawn in turn, each in every second frame.
  const even = tick++ % 2 === 0 || tick < 8; moon.shadow.needsUpdate = even; if (!even || tick < 8) reflection.render(renderer, scene, camera, [floor, ...here.quiet, night, dust.points]);
  lens.render(dt, { exposure: tune.exposure, focus: dev.eye ? dev.eye[3] ?? 5 : focus, kick: kick * 0.7, beam: tune.beam });
};

let ratio = 1, quality = 1, spent = 0, counted = 0;
const fit = (): void => {
  const w = innerWidth, h = innerHeight;
  ratio = Math.min(devicePixelRatio, strong ? 1.6 : 1.25) * quality;
  renderer.setPixelRatio(ratio); renderer.setSize(w, h);
  camera.aspect = w / h; camera.fov = w / h < 1 ? 42 : 34; camera.updateProjectionMatrix();
  thin.uThin.value = Math.tan((camera.fov * Math.PI) / 360) / (h * ratio) * 0.9; dust.size.value = (h * ratio) / Math.tan((camera.fov * Math.PI) / 360);
  lens.resize(w, h, ratio);
};
addEventListener('resize', fit);
fit();
{ // What metal and glass see: the street from the middle of the square.
  const p = new THREE.PMREMGenerator(renderer), hide = [ufo.root, dust.points, ...cast.map((c) => c.root)];
  frame(0.001); hide.forEach((o) => { o.visible = false; });
  scene.environment = p.fromScene(scene, 0.01, 0.2, 200, { size: 128, position: new THREE.Vector3(0, 3.2, 1) }).texture; scene.environmentIntensity = 0.5; hide.forEach((o) => { o.visible = true; });
}
// For looking at one thing at a time while it is being made.
if (import.meta.env.DEV) Object.assign(window, { x: { renderer, scene, camera, ufo, frame, point, eye, lens, here, THREE, glows, rim, reflection, moon, fill, tune, dev, sound, cast, world, pool, said, plenty, ball, finish: () => { cast.forEach((c) => { c.hooked = true; }); }, press: (v: boolean) => { pressed = v; }, mine: () => { yours = true; }, state: () => ({ hold, close, finale, life, since, on, open: hud.open }) } });
frame(0.001); // The still picture of the street gives way to the street.
const still = document.querySelector('.first'); still?.classList.add('gone'); setTimeout(() => still?.remove(), 1500);
let last = performance.now();
renderer.setAnimationLoop((now) => { const dt = Math.min(0.05, Math.max(0, now - last) / 1000); last = now; frame(dt);
  // A slower machine gets fewer dots and less hair, and keeps the rhythm.
  if (life > 2 && !document.hidden && dt < 0.05) { spent += dt; if (++counted === 45) { const each = spent / counted; if (each > 0.0215 && quality > 0.5) { quality = Math.max(0.5, quality * 0.84); plenty.k = Math.max(0.3, plenty.k * 0.8); if (quality < 0.75) lens.lean(); fit(); } spent = counted = 0; } }
});
