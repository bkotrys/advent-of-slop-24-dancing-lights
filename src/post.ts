import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { Air } from './air';
import type { Glow } from './air';

/** The scene, with its depth kept for all that follows. */
class Shot extends Pass {
  readonly target: THREE.WebGLRenderTarget;
  private readonly quad: FullScreenQuad;
  constructor(private readonly scene: THREE.Scene, private readonly camera: THREE.Camera, w: number, h: number, samples: number) {
    super();
    this.needsSwap = false;
    this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { t: { value: this.target.texture } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'varying vec2 vUv; uniform sampler2D t; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.); }',
    }));
  }
  override setSize(w: number, h: number): void {
    if (w === this.target.width && h === this.target.height) return;
    this.target.setSize(w, h);
    // The air reads the depth before the scene is drawn again, and must not bring back one of the old size.
    const depth = this.target.depthTexture!;
    Object.assign(depth.image as object, { width: w, height: h });
    depth.needsUpdate = true;
  }
  override render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget): void {
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(read);
    this.quad.render(renderer);
  }
}

/** The camera's own part in the picture: focus, glow, grain and print. */
export class Lens {
  readonly air: Air;
  private readonly composer: EffectComposer;
  private readonly ao: GTAOPass | null;
  private readonly bloom: UnrealBloomPass;
  private readonly final: ShaderPass;
  private readonly shot: Shot;
  private readonly looked = new THREE.Vector3(0, 0, -1);

  constructor(private readonly renderer: THREE.WebGLRenderer, scene: THREE.Scene, private readonly camera: THREE.PerspectiveCamera, strong: boolean, beam: THREE.SpotLight, gobo: THREE.Texture, glows: Glow[]) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType }));
    this.shot = new Shot(scene, camera, size.x, size.y, strong ? 4 : 2);
    const depth = this.shot.target.depthTexture!;
    this.composer.addPass(this.shot);
    this.air = new Air(camera, beam, gobo, glows, depth, strong ? 18 : 10);
    this.ao = strong ? new GTAOPass(scene, camera, size.x, size.y, { depthTexture: depth }) : null;
    if (this.ao) {
      this.ao.updateGtaoMaterial({ radius: 0.42, distanceExponent: 1.4, thickness: 0.8, scale: 1.2, samples: 10, distanceFallOff: 1, screenSpaceRadius: false });
      this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1, rings: 2, samples: 12 });
      this.composer.addPass(this.ao);
    }
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.17, 0.6, 1.5);
    this.composer.addPass(this.bloom);
    this.final = new ShaderPass(new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null }, uTime: { value: 0 }, uExposure: { value: 1 }, uAspect: { value: 1 }, uKick: { value: 0 }, uPixel: { value: new THREE.Vector2() },
        tDepth: { value: depth }, tAir: { value: this.air.target.texture }, uFocus: { value: 12 }, uOpen: { value: this.ao ? 1 : 0 }, uSweep: { value: new THREE.Vector2() }, uRange: { value: new THREE.Vector2(camera.near, camera.far) },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 uPixel, uRange;
        uniform float uTime, uExposure, uAspect, uKick, uFocus, uOpen;
        uniform sampler2D tDepth, tAir; uniform vec2 uSweep;
        float far(vec2 p){ return uRange.x * uRange.y / (uRange.y - texture2D(tDepth, p).r * (uRange.y - uRange.x)); }
        float ring(float z){ return min(.0085, max(0., abs(1. / uFocus - 1. / z) - .006) * .085); }
        float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        vec3 agx(vec3 c){
          mat3 a = mat3(.842479, .0423282, .0423756, .0784336, .878468, .0784336, .0792237, .0791661, .879142);
          c = clamp((log2(max(a * c, 1e-10)) + 12.47393) / 16.5, 0., 1.);
          vec3 x2 = c * c, x4 = x2 * x2;
          c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + .4298 * x2 + .1191 * c - .00232;
          float l = dot(c, vec3(.2126, .7152, .0722));
          c = mix(vec3(l), pow(max(c, 0.), vec3(1.1)), 1.08);
          mat3 b = mat3(1.19688, -.0528969, -.0529716, -.0980209, 1.1519, -.0980434, -.0990297, -.0989612, 1.15107);
          return max(b * c, 0.); }
        void main(){
          vec2 q = vUv - .5; float r2 = dot(q * vec2(uAspect, 1.), q * vec2(uAspect, 1.));
          vec2 uv = .5 + q * (.985 - .006 * uKick + .012 * r2), off = q * r2 * (.0007 + .0022 * uKick);
          vec3 c = vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
          if (uOpen > .5) {
            float z = far(uv), own = ring(z), a0 = 6.2831853 * h(gl_FragCoord.xy + 7.), reach = max(own, .0036);
            vec3 sum = c; float w = 1., slid = smoothstep(.0006, .0022, length(uSweep));
            for (int i = 0; i < 26; i++) {
              float t = (float(i) + .5) / 26., r = sqrt(t) * reach, a = float(i) * 2.39996323 + a0;
              vec2 way = vec2(cos(a) / uAspect, sin(a));
              // Every other look is for the movement of the camera, and stays as sharp as the thing is.
              if (slid > 0. && (i & 1) == 1) { sum += min(texture2D(tDiffuse, uv + way * sqrt(t) * own + uSweep * (fract(float(i) * .618 + a0) - .5)).rgb, vec3(16.)) * slid; w += slid; continue; }
              vec2 p = uv + way * r;
              float zz = far(p), theirs = ring(zz);
              // A sharp thing does not bleed into a soft one behind it; a soft thing in front does.
              float k = zz < z - .05 * z ? smoothstep(r * .7, r, theirs) : smoothstep(r * .7, r * 1.02, own);
              vec3 s = min(texture2D(tDiffuse, p).rgb, vec3(16.)); k *= 1. + .6 * smoothstep(1., 6., s.g); sum += s * k; w += k; }
            c = sum / w; }
          vec4 haze = vec4(0.); vec3 glow = vec3(0.);
          { float a0 = 6.2831853 * h(gl_FragCoord.xy + 3.);
            for (int i = 0; i < 8; i++) { float a = float(i) * 2.39996323 + a0, r = sqrt((float(i) + .5) / 8.); vec2 o = vec2(cos(a), sin(a)) * r * uPixel;
              haze += texture2D(tAir, uv + o * 6.);
              // Film: strong light goes through, comes back from behind, and leaves a red edge.
              glow += max(vec3(0.), min(texture2D(tDiffuse, uv + o * 20.).rgb, vec3(9.)) - 1.2); } }
          haze /= 8.; c = c * haze.a + haze.rgb + glow / 8. * vec3(.070, .015, .004);
          c *= uExposure * mix(1., .42, smoothstep(.2, 1.15, r2 * 1.1));
          c = agx(c);
          // The print: deep shadows that keep a little cold, a firm middle, warm soft highlights.
          c = mix(c, c * c * (3. - 2. * c), .55);
          c = c * vec3(1.02, 1., .97) + vec3(.003, .007, .014) * (1. - c);
          float l = dot(c, vec3(.2126, .7152, .0722));
          c = mix(vec3(l) * vec3(.88, .98, 1.14), c, .74 + .30 * smoothstep(.04, .4, l));
          float g = h(gl_FragCoord.xy + fract(uTime * 7.13) * 911.) + h(gl_FragCoord.xy * .5 + fract(uTime * 3.7) * 577.) - 1.;
          c += g * (.022 + .035 * (1. - smoothstep(0., .35, l))) * (.35 + l * 2.);
          gl_FragColor = vec4(clamp(c, 0., 1.), 1.); }`,
    }));
    this.composer.addPass(this.final);
  }

  resize(w: number, h: number, ratio: number): void {
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.final.uniforms.uAspect!.value = w / h;
    this.air.target.setSize(Math.ceil((w * ratio) / 2), Math.ceil((h * ratio) / 2));
    this.final.uniforms.uPixel!.value.set(1 / (w * ratio), 1 / (h * ratio));
  }

  /** Without the soft shade in the corners, for machines that find the rest enough. */
  lean(): void { if (this.ao) this.ao.enabled = false; }

  render(dt: number, o: { exposure: number; focus: number; kick: number; beam: number }): void {
    const u = this.final.uniforms;
    u.uTime!.value = (u.uTime!.value + dt) % 1000;
    u.uExposure!.value = o.exposure;
    u.uFocus!.value = o.focus;
    u.uKick!.value = o.kick;
    // How far the picture has slid since the last frame: a shutter stays open for half of it.
    const cam = this.camera, look = cam.getWorldDirection(new THREE.Vector3()).multiplyScalar(o.focus).add(cam.position);
    const was = this.looked.clone().project(cam);
    const sweep = u.uSweep!.value as THREE.Vector2;
    if (Math.abs(was.x) < 0.5 && Math.abs(was.y) < 0.5 && was.z < 1) sweep.set(was.x, was.y).multiplyScalar(0.25);
    else sweep.set(0, 0);
    this.looked.copy(look);
    this.renderer.info.reset();
    // The air is a frame behind the things in it, which nobody sees and which saves drawing them twice.
    this.air.render(this.renderer, u.uTime!.value as number, o.beam);
    this.composer.render(dt);
  }
}
