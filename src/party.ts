import * as THREE from 'three';
import { step } from './rig';
import { air } from './sdf';

/** Dust: what floats in the beam, and what flies up where somebody lands. */
export class Dust {
  readonly points: THREE.Points;
  private readonly p: Float32Array; private readonly v: Float32Array; private readonly a: Float32Array; private next = 0;
  constructor(private readonly n: number, spot: { map: { value: THREE.Texture }; matrix: { value: THREE.Matrix4 }; power: { value: number } }) {
    const g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 3).fill(-99); this.v = new Float32Array(n * 3); this.a = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aLife', new THREE.BufferAttribute(this.a, 1));
    const fixed = 420, q = new Float32Array(fixed * 3).map(() => Math.random()), motes = new THREE.BufferGeometry(); motes.setAttribute('position', new THREE.BufferAttribute(q, 3));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uSize: this.size },
      vertexShader: 'attribute float aLife; varying float vL; uniform float uSize; void main(){ vL = aLife; vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = uSize * (.10 + .26 * (1. - aLife)) / -m.z; }',
      fragmentShader: 'varying float vL; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., .0, d) * vL * .22; if (a < .004) discard; gl_FragColor = vec4(vec3(.30, .27, .235), a); }' }));
    this.points.frustumCulled = false;
    // Motes and small moths that only show where the light is.
    const glint = new THREE.Points(motes, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...air, uSize: this.size, tGobo: spot.map, uSpot: spot.matrix, uPower: spot.power, uMid: this.mid },
      vertexShader: `uniform float uLife, uSize, uPower; uniform mat4 uSpot; uniform sampler2D tGobo; uniform vec3 uMid; varying vec3 vC;
        void main(){ float s = position.x * 77. + position.y * 31.; vec3 p = position * vec3(4., 5.4, 4.) + vec3(.13 * uLife * (position.z - .3), -.09 * uLife, .1 * uLife * (position.x - .5)); p.x = mod(p.x, 4.) - 2.; p.z = mod(p.z, 4.) - 2.; p.y = mod(p.y, 5.4);
          bool moth = position.z > .955; if (moth) p += .35 * vec3(sin(uLife * 2.3 + s) + .4 * sin(uLife * 7.1 + s), .8 * sin(uLife * 3.1 + s * 2.), cos(uLife * 2.7 + s));
          p += uMid + .05 * vec3(sin(uLife + s), sin(uLife * .7 + s), cos(uLife * .9 + s)); vec4 q = uSpot * vec4(p, 1.); q.xyz /= q.w; vC = (length(q.xy - .5) < .5 && q.w > 0. ? texture2D(tGobo, q.xy).rgb : vec3(0.)) * uPower * (moth ? .05 * (.5 + .5 * sin(uLife * 70. + s)) : .014) / max(1., q.w * .5);
          vec4 m = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = max(1.6, uSize * (moth ? .034 : .011) / -m.z); }`,
      fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * smoothstep(1., .3, d), 1.); }' }));
    glint.frustumCulled = false; this.points.add(glint);
  }
  readonly size = { value: 1000 }; readonly mid = { value: new THREE.Vector3() };
  puff(at: THREE.Vector3, n: number): void { for (let i = 0; i < n; i++) { const k = this.next++ % this.n, a = Math.random() * 6.283, s = 0.6 + Math.random() * 1.5; this.p.set([at.x + Math.cos(a) * 0.2, at.y + 0.05, at.z + Math.sin(a) * 0.2], k * 3); this.v.set([Math.cos(a) * s, 0.3 + Math.random() * 0.7, Math.sin(a) * s], k * 3); this.a[k] = 0.7 + Math.random() * 0.3; } }
  update(dt: number): void {
    for (let i = 0; i < this.n; i++) { if (this.a[i]! <= 0) continue; this.a[i] = Math.max(0, this.a[i]! - dt * 0.85); const f = Math.exp(-dt * 3.2); for (let k = 0; k < 3; k++) { this.v[i * 3 + k]! *= f; this.p[i * 3 + k]! += this.v[i * 3 + k]! * dt; } if (this.a[i] === 0) this.p[i * 3 + 1] = -99; }
    this.points.geometry.attributes.position!.needsUpdate = this.points.geometry.attributes.aLife!.needsUpdate = true;
  }
}

/** The mirror ball: its tiles come from the windows of the town, one by one. */
export class Ball {
  readonly mesh: THREE.InstancedMesh; readonly light = new THREE.PointLight(0xffffff, 0, 0, 10); readonly at = new THREE.Vector3(1.5, 5.75, -3.0);
  private readonly from: THREE.Vector3[] = []; private readonly to: THREE.Vector3[] = []; private readonly when: number[] = []; private readonly core: THREE.Mesh; private readonly rope: THREE.Mesh;
  turn = 0; private readonly lit = { value: 0 };
  constructor(starts: THREE.Vector3[]) {
    const rows = 15, r = 0.92; for (let i = 0; i < rows; i++) { const lat = ((i + 0.5) / rows - 0.5) * Math.PI, n = Math.max(3, Math.round(rows * 2 * Math.cos(lat))); for (let k = 0; k < n; k++) { const lon = ((k + (i % 2) / 2) / n) * Math.PI * 2; this.to.push(new THREE.Vector3(Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat)).multiplyScalar(r)); this.from.push(starts[Math.floor(Math.random() * starts.length)]!.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 1.1, 0.1))); this.when.push(0.06 + 0.62 * ((i / rows) * 0.7 + Math.random() * 0.3)); } }
    const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.035, envMapIntensity: 5 });
    // Each tile sees the whole party in it, and now and then a lamp.
    glass.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uLit: this.lit }); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLit; float tile(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix), c = floor(r * 7. + .5); float h = tile(c), g = tile(c + 9.); totalEmissiveRadiance += (.04 + .24 * smoothstep(.45, 1., g) + 5. * step(.90, h)) * mix(vec3(1., .86, .66), .5 + .5 * cos(6.2832 * (vec3(0., .33, .67) + g * 3.)), .62) * (.12 + .88 * uLit); }'); };
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.183, 0.183, 0.018), glass, this.to.length); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.castShadow = false;
    this.core = new THREE.Mesh(new THREE.SphereGeometry(0.9, 32, 24), new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.6 })); this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 9, 6), new THREE.MeshStandardMaterial({ color: 0x202226, metalness: 0.8, roughness: 0.4 })); this.core.position.copy(this.at); this.rope.position.copy(this.at).add(new THREE.Vector3(0, 5.4, 0)); this.core.visible = this.rope.visible = false; this.light.position.copy(this.at);
    this.group.add(this.mesh, this.core, this.rope, this.light);
  }
  readonly group = new THREE.Group();
  /** `k`: 0 nothing, 1 all of it there. */
  update(dt: number, t: number, k: number): void {
    this.mesh.visible = k > 0; this.core.visible = this.rope.visible = k > 0.3; if (k <= 0) return; this.core.scale.setScalar(step(0.3, 0.8, k)); this.rope.scale.y = 1; this.rope.position.y = this.at.y + 5.4 + 9 * (1 - step(0.3, 0.7, k));
    this.turn += dt * 0.055 * step(0.8, 1, k); const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -this.turn * Math.PI * 2), m = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    this.to.forEach((to, i) => { const e = step(this.when[i]! , this.when[i]! + 0.28, k), end = to.clone().applyQuaternion(spin), face = new THREE.Quaternion().setFromUnitVectors(z, end.clone().normalize()), fly = new THREE.Quaternion().setFromEuler(new THREE.Euler(t * 5 + i, t * 3 + i * 2, 0)); end.add(this.at); const start = this.from[i]!; p.copy(start).lerp(end, e); p.y += Math.sin(Math.PI * e) * 1.6; p.z += Math.sin(Math.PI * e) * 2.2; q.copy(fly).slerp(face, step(0.7, 1, e)); one.setScalar(k < this.when[i]! ? 0.001 : 1); this.mesh.setMatrixAt(i, m.compose(p, q, one)); });
    this.mesh.instanceMatrix.needsUpdate = true; this.light.decay = 10 + (this.turn % 1000); this.light.intensity = 34 * step(0.86, 1, k); this.lit.value = step(0.84, 0.95, k);
  }
}
