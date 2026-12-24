import * as THREE from 'three';
import { Gobo } from './air';
import { egg, named, noise, rod, sculpt, smax, smin, solid } from './sdf';

/** You. A small ship, somebody in it, and the light. */
export class Ufo {
  readonly root = new THREE.Group();
  readonly gobo = new Gobo();
  readonly beam = new THREE.SpotLight(0xffffff, 1, 0, 0.27, 0.12, 1.15);
  readonly pilot = new THREE.Group();
  private readonly hull = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly hands: THREE.Group[] = [];
  private readonly bulbs: THREE.InstancedMesh;
  private readonly lens: THREE.MeshBasicMaterial;
  private readonly metal: { uBeat: THREE.IUniform; uUnder: THREE.IUniform };
  private readonly v = new THREE.Vector3();
  private readonly lean = new THREE.Vector2();
  private readonly leanV = new THREE.Vector2();
  private spin = 0;

  constructor(strong: boolean) {
    this.root.add(this.hull);
    const line: [number, number][] = [[0.36, -0.33], [0.42, -0.36], [0.5, -0.35], [0.54, -0.3], [0.8, -0.27], [0.84, -0.25], [1.28, -0.15], [1.33, -0.12], [1.62, -0.045], [1.7, -0.01], [1.715, 0.025], [1.69, 0.055], [1.55, 0.085], [1.5, 0.11], [1.08, 0.2], [1.04, 0.225], [0.8, 0.3], [0.78, 0.335], [0.735, 0.35], [0.7, 0.33]];
    const smooth: THREE.Vector2[] = [];
    line.forEach(([r, y], i) => { smooth.push(new THREE.Vector2(r, y)); const n = line[i + 1]; if (n) for (const t of [0.12, 0.5, 0.88]) smooth.push(new THREE.Vector2(r + (n[0] - r) * t, y + (n[1] - y) * t)); });
    this.metal = { uBeat: { value: 0 }, uUnder: { value: 0 } };
    const metal = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 1, roughness: 0.3 });
    metal.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.metal);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 1.4 / max(1.4, dot(reflectedLight.directSpecular, vec3(.33)));').replace('#include <common>', `#include <common>
        varying vec3 vAt; uniform float uBeat, uUnder;
        float hh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float hn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }
        float seam, plate, wear;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          { float r = length(vAt.xz), a = atan(vAt.z, vAt.x) / 6.2831853, n = r > 1.3 ? 24. : r > .82 ? 16. : 12., w = a * n + (vAt.y < 0. ? .5 : 0.); plate = floor(w) + floor(r * 3.) * 31. + step(0., vAt.y) * 77.;
            float side = abs(fract(w) - .5) * 6.2831853 * r / n, rib = min(abs(r - 1.305), min(abs(r - .82), abs(r - 1.06 - step(vAt.y, 0.) * 9.)));
            float gap = 6.2831853 * r / n * .5 - side; seam = smoothstep(.007, .002, min(gap, rib));
            // Rivets along the seams.
            vec2 rv = vec2(gap - .03, (fract(r * 11.) - .5) / 11.); float rivet = smoothstep(.011, .008, length(rv));
            wear = hn(vec2(a * 90., r * 9.)) * .5 + hn(vec2(a * 14., r * 30.) + 9.) * .5;
            float streak = hn(vec2(a * 260., r * 2.));
            diffuseColor.rgb *= (.72 + .3 * hh(vec2(plate, 3.))) * mix(vec3(1.), vec3(.9, .84, .74), smoothstep(.5, .8, wear)) * (.86 + .22 * streak) * (1. - .85 * seam) * (1. + .35 * rivet);
            if (hh(vec2(plate, 8.)) > .90) diffuseColor.rgb *= vec3(.55, .5, .46); }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(.20 + .22 * wear + .16 * hh(vec2(plate, 5.)) + seam * .4, .08, 1.);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { float a = hh(vec2(plate, 1.)) - .5, b = hh(vec2(plate, 2.)) - .5; normal = normalize(normal + (viewMatrix * vec4(a, 0., b, 0.)).xyz * .05 + (viewMatrix * vec4(hn(vAt.xz * 5.) - .5, 0., hn(vAt.zx * 5. + 4.) - .5, 0.)).xyz * .07); }`);
    };
    const shell = new THREE.Mesh(new THREE.LatheGeometry(smooth, 96), metal);
    this.hull.add(shell);
    const dark = new THREE.MeshStandardMaterial({ color: 0x15171a, metalness: 0.6, roughness: 0.45 });
    // What is under it: a lens in a collar, vents, three small feet, an aerial.
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.035, 14, 60), dark); collar.rotation.x = Math.PI / 2; collar.position.y = -0.36; this.hull.add(collar);
    this.lens = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.62, 40, 12, 0, Math.PI * 2, 0, 0.62), this.lens); glass.rotation.x = Math.PI; glass.position.y = 0.17; this.hull.add(glass);
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5, leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.2, 4, 10), dark), pad = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 10), dark); leg.position.set(Math.cos(a) * 0.98, -0.31, Math.sin(a) * 0.98); leg.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * -0.3); pad.scale.y = 0.4; pad.position.set(Math.cos(a) * 1.01, -0.43, Math.sin(a) * 1.01); this.hull.add(leg, pad); }
    { const aerial = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.009, 0.55, 6), dark); aerial.position.set(-0.86, 0.52, -0.2); aerial.rotation.z = 0.16; const tip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.35, 0.2) })); tip.position.set(-0.905, 0.79, -0.2); this.hull.add(aerial, tip); }
    // Lamps round the rim.
    this.bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.043, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), 24);
    const cups = new THREE.InstancedMesh(new THREE.TorusGeometry(0.05, 0.013, 8, 18), dark, 24), m = new THREE.Matrix4();
    for (let k = 0; k < 24; k++) { const a = ((k + 0.5) / 24) * Math.PI * 2; this.bulbs.setMatrixAt(k, m.makeRotationY(-a).setPosition(Math.cos(a) * 1.61, 0.072, Math.sin(a) * 1.61)); this.bulbs.setColorAt(k, new THREE.Color(1, 1, 1)); cups.setMatrixAt(k, m.makeRotationFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)).setPosition(Math.cos(a) * 1.61, 0.068, Math.sin(a) * 1.61)); }
    this.hull.add(this.bulbs, cups);
    // Dome and the one who sits in it.
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.72, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x9fb8b4, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.13, envMapIntensity: 3, clearcoat: 1, clearcoatRoughness: 0.03, depthWrite: false }));
    dome.scale.y = 1.06; dome.position.y = 0.32; dome.renderOrder = 20; this.hull.add(dome);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.735, 0.022, 10, 64), dark); ring.rotation.x = Math.PI / 2; ring.position.y = 0.335; this.hull.add(ring);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(0.72, 40), dark); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.31; this.hull.add(floor);
    named('pilot', () => {
      const skin = solid({ grain: [60, 60, 60], bump: 0.0012, roughness: 0.42, contrast: 0.35, flesh: 1 });
      const green = (x: number, y: number, z: number): [number, number, number] => { const s = 0.85 + 0.3 * noise(x * 14, y * 14, z * 14), belly = Math.max(0, Math.min(1, z * 5)); return [0.17 * s + belly * 0.09, 0.27 * s + belly * 0.05, 0.12 * s + belly * 0.03]; };
      const skull = (x: number, y: number, z: number): number => {
        const s = Math.abs(x); let d = smin(egg(x, y, z, 0, 0.17, -0.02, 0.185, 0.165, 0.175), egg(x, y, z, 0, 0.03, 0.045, 0.1, 0.095, 0.095), 0.11);
        d = smax(d, -egg(s, y, z, 0.085, 0.1, 0.155, 0.062, 0.05, 0.045), 0.03);
        d = smin(d, egg(s, y, z, 0.085, 0.147, 0.12, 0.058, 0.02, 0.035), 0.04); d = smin(d, rod(s, y, z, 0.05, 0.155, 0.15, 0.012, 0.13, 0.135, 0.1, 0.01), 0.03);
        for (const e of [-1, 1]) d = smax(d, -egg(x, y, z, e * 0.012, 0.045, 0.142, 0.0055, 0.009, 0.012), 0.008);
        d = smax(d, -rod(x, y, z, -0.045, -0.008 , 0.136, 0.005, 0.045, 0.002, 0.136, 0.005), 0.012); d = smin(d, rod(x, y, z, -0.03, -0.022, 0.128, 0.011, 0.03, -0.02, 0.128, 0.011), 0.014);
        return smin(d, rod(x, y, z, 0, -0.2, -0.02, 0.05, 0, -0.02, 0, 0.04), 0.05); };
      this.head.add(new THREE.Mesh(sculpt(skull, [-0.24, -0.22, -0.24], [0.24, 0.38, 0.24], 0.0085, green), skin));
      const eye = new THREE.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.03, clearcoat: 1, envMapIntensity: 4 });
      for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.062, 28, 20), eye); e.scale.set(1.02, 0.78, 0.62); e.position.set(s * 0.083, 0.098, 0.128); e.rotation.set(0, s * 0.5, s * -0.28); this.head.add(e); }
      // Headphones: this is a professional.
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.013, 10, 40, Math.PI), dark); band.position.set(0, 0.15, -0.03); band.scale.set(1, 1.03, 2.2); this.head.add(band);
      for (const s of [-1, 1]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.07, 0.05, 28), new THREE.MeshStandardMaterial({ color: 0xa3261c, roughness: 0.3 })), pad = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.02, 12, 28), dark); cup.rotation.z = pad.rotation.y = Math.PI / 2; cup.position.set(s * 0.21, 0.13, -0.03); pad.position.set(s * 0.18, 0.13, -0.03); this.head.add(cup, pad); }
      const suit = solid({ grain: [90, 90, 90], bump: 0.001, roughness: 0.5, contrast: 0.4 });
      const body = new THREE.Mesh(sculpt((x, y, z) => smin(egg(x, y, z, 0, 0.09, 0, 0.13, 0.16, 0.1), rod(Math.abs(x), y, z, 0.05, 0.2, 0, 0.05, 0.13, 0.16, 0, 0.04), 0.05), [-0.22, -0.1, -0.15], [0.22, 0.32, 0.15], 0.011, (_x, y) => (y > 0.21 ? [0.55, 0.5, 0.42] : [0.3, 0.12, 0.05])), suit); this.pilot.add(body);
      for (const s of [-1, 1]) { const hand = new THREE.Group(), g = sculpt((x, y, z) => { let d = smin(rod(x, y, z, 0, -0.2, -0.08, 0.026, 0, -0.03, 0, 0.018), egg(x, y, z, 0, 0, 0, 0.026, 0.03, 0.014), 0.02); for (let k = -1; k <= 1; k++) d = smin(d, rod(x, y, z, k * 0.013, 0.02, 0, 0.009, k * 0.027, 0.085, 0.008, 0.007), 0.008); return smin(d, rod(x, y, z, -s * 0.02, 0, 0, 0.008, -s * 0.05, 0.03, 0.012, 0.007), 0.01); }, [-0.07, -0.23, -0.11], [0.07, 0.11, 0.04], 0.006, green); hand.add(new THREE.Mesh(g, skin)); hand.position.set(s * 0.2, 0.17, 0.16); this.hands.push(hand); this.pilot.add(hand); }
    });
    this.head.position.y = 0.34; this.pilot.add(this.head); this.pilot.position.set(0, 0.32, 0.02); this.hull.add(this.pilot);
    // The deck in front of the pilot: two small records.
    for (const s of [-1, 1]) { const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.012, 36), new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.3, metalness: 0.2 })), label = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.014, 24), new THREE.MeshStandardMaterial({ color: s > 0 ? 0xd08a20 : 0x2a7f8f, roughness: 0.6 })); disc.add(label); disc.position.set(s * 0.17, 0.47, 0.42); disc.rotation.x = 0.34; this.hull.add(disc); }
    const cabin = new THREE.PointLight(0x9fe6c4, 0.55, 2.2, 1.6); cabin.position.set(0, 0.86, 0.42); this.hull.add(cabin);
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = o !== glass && o !== dome; o.receiveShadow = false; } });
    this.pilot.traverse((o) => { o.castShadow = false; });

    this.beam.map = this.gobo.target.texture;
    this.beam.castShadow = true;
    this.beam.shadow.mapSize.setScalar(strong ? 2048 : 1024);
    this.beam.shadow.camera.near = 0.7; this.beam.shadow.camera.far = 14;
    this.beam.shadow.bias = -0.0016; this.beam.shadow.normalBias = 0.014; this.beam.shadow.radius = strong ? 5 : 3;
    this.root.add(this.beam);
  }

  /** `pool`: where the light should fall. `power`: how bright. `dance`: when it is your turn. */
  update(dt: number, t: number, beat: number, pool: THREE.Vector3, o: { power: number; hold: number; high: number; dance: number; aside: number }): void {
    const p = this.root.position, goal = new THREE.Vector3(pool.x + 0.12 * Math.sin(t * 0.9), o.high + 0.09 * Math.sin(t * 1.7) + 0.05 * Math.sin(t * 2.9), pool.z + 2.1);
    // Its own dance floor is the air to the left of the mirror ball.
    goal.lerp(new THREE.Vector3(-3.2, 5.0, -1.2), o.aside);
    if (o.dance) goal.add(new THREE.Vector3(Math.sin(beat * Math.PI * 0.5) * 1.1, Math.abs(Math.sin(beat * Math.PI)) * 0.45, Math.cos(beat * Math.PI * 0.5) * 0.4).multiplyScalar(o.dance));
    const k = 26, c = 8.2, was = this.v.clone();
    for (let left = dt; left > 0; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.v.addScaledVector(goal.clone().sub(p), k * h).multiplyScalar(Math.exp(-c * h)); p.addScaledVector(this.v, h); }
    const push = this.v.clone().sub(was).divideScalar(Math.max(dt, 1e-3));
    // It leans the way it is going, a little late, as heavy things do.
    const lx = THREE.MathUtils.clamp(-this.v.x * 0.055 - push.x * 0.006, -0.5, 0.5) + 0.03 * Math.sin(t * 1.3) + o.dance * 0.34 * Math.sin(beat * Math.PI), lz = THREE.MathUtils.clamp(this.v.z * 0.05 + push.z * 0.006, -0.4, 0.4) + 0.025 * Math.sin(t * 1.1 + 2) + o.dance * 0.22 * Math.cos(beat * Math.PI);
    for (let left = dt; left > 0; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.leanV.x += ((lx - this.lean.x) * 90 - this.leanV.x * 9) * h; this.leanV.y += ((lz - this.lean.y) * 90 - this.leanV.y * 9) * h; this.lean.addScaledVector(this.leanV, h); }
    this.spin += dt * (0.25 + o.dance * 5);
    this.hull.rotation.set(this.lean.y + 0.2, 0, this.lean.x);
    this.bulbs.parent!.children[0]!.rotation.y = this.spin;
    this.beam.position.set(0, -0.42, 0);
    this.beam.target.position.copy(pool); this.beam.target.updateMatrixWorld();
    this.beam.angle = 0.262 + 0.02 * Math.exp(-(beat % 1) * 5) - 0.02 * o.hold;
    const w = 1 + 0.16 * Math.exp(-(beat % 1) * 5);
    this.beam.intensity = o.power * w;
    Object.assign(this.gobo.m.uniforms, {});
    this.gobo.m.uniforms.uTurn!.value = t * 0.55; this.gobo.m.uniforms.uBeat!.value = beat; this.gobo.m.uniforms.uHold!.value = o.hold;
    const glow = Math.min(1, o.power / 60);
    this.lens.color.setRGB(7 * glow * w, 5.6 * glow * w, 4.6 * glow * w).lerp(new THREE.Color(2, 8, 6).multiplyScalar(glow), o.hold * 0.7);
    const col = new THREE.Color();
    for (let i = 0; i < 24; i++) { const on = Math.max(0.14, Math.max(0, Math.cos(((i / 24) * 6 - beat * 0.5) * Math.PI * 2)) ** 3) * (0.6 + 0.4 * w); col.setHSL((i % 3) / 3 + 0.02, 0.85, 0.5).lerp(new THREE.Color(1, 0.75, 0.45), 0.35).multiplyScalar(on * 4.2); this.bulbs.setColorAt(i, col); }
    this.bulbs.instanceColor!.needsUpdate = true;
    // The pilot: nods to the beat, looks where the light is, scratches when it likes something.
    const nod = Math.pow(Math.max(0, Math.sin(beat * Math.PI * 2)), 1.5), groove = Math.min(1, o.power / 40);
    this.head.rotation.set(0.12 + nod * 0.2 * groove, 0.25 * Math.sin(t * 0.7) - this.lean.x * 0.8, 0.16 * Math.sin(beat * Math.PI) * groove + this.lean.x * 0.5);
    this.head.position.y = 0.34 - nod * 0.018 * groove; this.pilot.rotation.z = -0.08 * Math.sin(beat * Math.PI) * groove; this.pilot.rotation.y = o.dance * beat * Math.PI * 0.5;
    this.hands.forEach((h, i) => { const s = i ? 1 : -1, up = Math.max(o.dance, i ? o.hold : 0); h.position.set(s * (0.2 - 0.02 * groove), 0.17 + up * (0.26 + 0.05 * Math.sin(beat * Math.PI * 2)), 0.27 - up * 0.12 + 0.035 * Math.sin(beat * Math.PI * 2 + i * 2) * groove); h.rotation.set(0.95 - up * 1.1, 0, -s * 0.25 + up * 0.5 * Math.sin(beat * Math.PI) - s * up * 0.2); });
  }
}
