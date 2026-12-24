import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/** A lamp as the mist sees it. */
export type Glow = { at: THREE.Vector3; color: THREE.Vector3 };
const quad = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

/** The glass in front of the lamp: colours that turn, and a bright middle. */
export class Gobo {
  readonly target = new THREE.WebGLRenderTarget(320, 320, { type: THREE.HalfFloatType, depthBuffer: false });
  readonly m = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { uTurn: { value: 0 }, uBeat: { value: 0 }, uOn: { value: 1 }, uHold: { value: 0 } }, vertexShader: quad,
    fragmentShader: /* glsl */ `varying vec2 vUv; uniform float uTurn, uBeat, uOn, uHold;
      vec3 hue(float a){ return .5 + .5 * cos(6.2831853 * (a + vec3(0., .67, .33))); }
      void main(){
        vec2 p = vUv * 2. - 1.; float r = length(p), pulse = exp(-fract(uBeat) * 4.);
        // Three rings of round glasses, that turn against each other.
        vec3 c = vec3(0.); float a = atan(p.y, p.x) / 6.2831853;
        for (int k = 0; k < 3; k++) { float f = float(k), n = 5. + 5. * f, at = .27 + .26 * f, w = a * n + uTurn * (k == 1 ? -1. : 1.) * (1. + .3 * f) * n * .16; float id = floor(w + .5);
          float d = length(vec2((w - id) / n * 6.2831853 * r, r - at)), size = .098 + .012 * f; vec3 h = hue(fract((mod(id, n) + f * 2.) * .37 + floor(uBeat * .25) * .13));
          c += pow(max(h, 0.), vec3(1.35)) * smoothstep(size, size * .68, d) * (1.55 + 1.2 * pulse * step(.5, fract((mod(id, n) + floor(uBeat)) * .5))); }
        vec3 plain = vec3(1., .88, .74) * (.62 + .5 * exp(-r * r * 5.));
        c = plain * (1. - .45 * smoothstep(.0, 1., dot(c, vec3(.4)))) + c * 1.35;
        c = mix(c, vec3(.55, 1.15, .95) * (.9 + .35 * sin(r * 34. - uTurn * 22.)) * 1.7, uHold * .75);
        c *= smoothstep(1., .93, r) * (1. + .35 * smoothstep(.86, .92, r));
        gl_FragColor = vec4(max(c, 0.) * uOn, 1.); }`,
  });
  private readonly quad = new FullScreenQuad(this.m);
  render(renderer: THREE.WebGLRenderer): void { renderer.setRenderTarget(this.target); this.quad.render(renderer); renderer.setRenderTarget(null); }
}

/** The night air: the beam and everyone's shadow in it, mist round the lamps, and more of it further off. */
export class Air {
  readonly target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly m: THREE.ShaderMaterial;
  private readonly quad: FullScreenQuad;
  readonly ball = new THREE.Vector4(0, 0, 0, 0);

  constructor(private readonly camera: THREE.PerspectiveCamera, private readonly beam: THREE.SpotLight, gobo: THREE.Texture, private readonly lights: Glow[], depth: THREE.Texture, steps: number) {
    this.m = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, vertexShader: quad,
      uniforms: {
        tDepth: { value: depth }, tShadow: { value: null }, tGobo: { value: gobo }, uShade: { value: 0 }, uTime: { value: 0 }, uUnproject: { value: new THREE.Matrix4() }, uWorld: { value: new THREE.Matrix4() }, uSpot: { value: new THREE.Matrix4() },
        uEye: { value: new THREE.Vector3() }, uAt: { value: lights.map((l) => l.at) }, uColor: { value: lights.map((l) => l.color) }, uTip: { value: new THREE.Vector3() }, uWay: { value: new THREE.Vector3() }, uCos: { value: 0.9 }, uBeam: { value: new THREE.Vector3() }, uBall: { value: this.ball },
      },
      fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D tDepth, tShadow, tGobo; uniform float uShade, uTime, uCos; uniform mat4 uUnproject, uWorld, uSpot; uniform vec3 uEye, uTip, uWay, uBeam; uniform vec4 uBall;
        uniform vec3 uAt[${lights.length}], uColor[${lights.length}];
        float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
          return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y), mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }
        float thick(vec3 p){ vec3 q = p * vec3(.9, 1.3, .9) + vec3(uTime * .11, -uTime * .06, uTime * .05); float a = n3(q) * .6 + n3(q * 2.9 + 4.) * .4; return .5 + 1.5 * smoothstep(.3, .75, a); }
        void main(){
          float depth = texture2D(tDepth, vUv).r;
          vec4 v = uUnproject * vec4(vUv * 2. - 1., depth * 2. - 1., 1.); v.xyz /= v.w;
          float end = depth > .99999 ? 400. : length(v.xyz); vec3 ray = normalize(mat3(uWorld) * v.xyz);
          float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          vec3 sum = vec3(0.);
          for (int l = 0; l < ${lights.length}; l++) {
            vec3 to = uAt[l] - uEye; float mid = dot(to, ray), D = max(.10, length(to - ray * mid));
            sum += uColor[l] * (atan((end - mid) / D) - atan(-mid / D)) / D * (.8 + .4 * n3(vec3(vUv * 7., uTime * .1 + float(l)))) * .012; }
          // Between the two walls of the cone.
          vec3 co = uEye - uTip; float dv = dot(ray, uWay), cv = dot(co, uWay), c2 = uCos * uCos, a = dv * dv - c2, b = 2. * (dv * cv - dot(ray, co) * c2), c = cv * cv - dot(co, co) * c2, q = b * b - 4. * a * c;
          if (q > 0. && uBeam.r + uBeam.g > .001) {
            q = sqrt(q); float t0 = (-b + q) / (2. * a), t1 = (-b - q) / (2. * a); if (t0 > t1) { float s = t0; t0 = t1; t1 = s; }
            if (a > 0.) { t0 = cv + t1 * dv > 0. ? t1 : 1e3; t1 = end; }
            t0 = max(t0, 0.); t1 = min(t1, end);
            if (t1 > t0 && cv + .5 * (t0 + t1) * dv > 0.) {
              vec3 s = vec3(0.);
              for (int i = 0; i < ${steps}; i++) { vec3 p = uEye + ray * mix(t0, t1, (float(i) + j) / ${steps}.);
                vec4 m = uSpot * vec4(p, 1.); m.xyz /= m.w; float lit = uShade > .5 ? step(m.z - .0006, texture2D(tShadow, m.xy).r) : 1., d = max(.5, dot(p - uTip, uWay));
                s += texture2D(tGobo, m.xy).rgb * lit * thick(p) / (d * (.55 + d * .16)); }
              sum += uBeam * s * (t1 - t0) / ${steps}.; } }
          // Rays from the mirror ball.
          if (uBall.w > .001) { vec3 s = vec3(0.), to = uBall.xyz - uEye; float mid = dot(to, ray), D = max(.3, length(to - ray * mid)), a0 = atan(max(-mid, -9.) / D), a1 = atan(min(end - mid, 9.) / D); if (a1 > a0) {
              for (int i = 0; i < 10; i++) { float t = mid + D * tan(mix(a0, a1, (float(i) + j) / 10.)); vec3 d = normalize(uEye + ray * t - uBall.xyz);
                float lat = asin(clamp(d.y, -1., 1.)) * 7., row = floor(lat), n = max(3., floor(26. * cos((row + .5) / 7.))), lon = (atan(d.x, d.z) / 6.2831853 + .5 + uBall.w * (mod(row, 2.) < 1. ? 1. : .86)) * n;
                float id = fract(sin(dot(vec2(mod(floor(lon), n), row), vec2(12.9898, 78.233))) * 43758.5453); vec2 f = abs(vec2(fract(lon), fract(lat)) - .5);
                s += (.4 + .6 * cos(6.2831853 * (id + vec3(0., .33, .67)))) * smoothstep(.4, .1, max(f.x, f.y)) * step(.55, id); }
              sum += max(s, 0.) * (a1 - a0) / D * .011; } }
          // Mist: thicker near the ground, and cold where the moon comes through it.
          float reach = min(end, 170. / (1. + 26. * max(0., ray.y))), low = exp(-max(0., uEye.y + ray.y * min(end, 40.)) * .55) * smoothstep(9., 26., end) * (.4 + .9 * n3((uEye + ray * min(end, 60.)) * vec3(.16, .5, .16) + uTime * .03));
          float keep = exp(-max(0., reach - 11.) * .0085) * (1. - .38 * low);
          float moon = pow(max(0., dot(ray, normalize(vec3(-.34, .2, -1.)))), 5.);
          gl_FragColor = vec4(sum + (vec3(.0125, .0185, .031) + vec3(.030, .036, .046) * moon) * (1. - keep), keep); }`,
    });
    this.quad = new FullScreenQuad(this.m);
  }

  render(renderer: THREE.WebGLRenderer, time: number, strength: number): void {
    const u = this.m.uniforms, map = this.beam.shadow.map;
    u.tShadow!.value = map?.depthTexture ?? null;
    u.uShade!.value = map?.depthTexture ? 1 : 0;
    u.uTime!.value = time;
    u.uUnproject!.value.copy(this.camera.projectionMatrixInverse);
    u.uWorld!.value.copy(this.camera.matrixWorld);
    u.uEye!.value.setFromMatrixPosition(this.camera.matrixWorld);
    u.uSpot!.value.copy(this.beam.shadow.matrix);
    (u.uTip!.value as THREE.Vector3).setFromMatrixPosition(this.beam.matrixWorld);
    (u.uWay!.value as THREE.Vector3).setFromMatrixPosition(this.beam.target.matrixWorld).sub(u.uTip!.value as THREE.Vector3).normalize();
    u.uCos!.value = Math.cos(this.beam.angle);
    (u.uBeam!.value as THREE.Vector3).set(this.beam.color.r, this.beam.color.g, this.beam.color.b).multiplyScalar(strength);
    renderer.setRenderTarget(this.target);
    this.quad.render(renderer);
  }
}
