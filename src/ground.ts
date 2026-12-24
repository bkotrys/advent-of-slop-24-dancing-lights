import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const quad = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

/** Two metres of old cobbles, computed once on the graphics card: slope in rg, height in b, which stone in a. */
const cobbles = (renderer: THREE.WebGLRenderer, size: number): THREE.Texture => {
  const make = (type: THREE.TextureDataType, mips: boolean): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(size, size, { type, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter });
  const rough = make(THREE.HalfFloatType, false), out = make(THREE.HalfFloatType, true);
  const draw = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, to: THREE.WebGLRenderTarget): void => {
    const q = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: quad, fragmentShader, uniforms, depthTest: false, depthWrite: false }));
    renderer.setRenderTarget(to);
    q.render(renderer);
    q.dispose();
  };
  draw(/* glsl */ `varying vec2 vUv;
    float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    vec2 h2(vec2 p){ return vec2(h1(p), h1(p + 17.3)); }
    float vn(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h1(mod(i, n)), h1(mod(i+vec2(1,0), n)), f.x), mix(h1(mod(i+vec2(0,1), n)), h1(mod(i+1., n)), f.x), f.y); }
    void main(){
      vec2 N = vec2(14., 18.), p = vUv * N; float f1 = 9., f2 = 9.; vec2 id = vec2(0.);
      p += .22 * (vec2(vn(vUv * 9., 9.), vn(vUv * 9. + 4., 9.)) - .5);
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        float row = floor(p.y) + float(j); vec2 c = vec2(floor(p.x - .5 * mod(row, 2.)) + float(i), row), w = mod(c, N);
        vec2 at = c + vec2(.5 * mod(row, 2.), 0.) + .5 + .34 * (h2(w) - .5), d = abs(p - at); d.x *= .92 + .2 * h1(w + 3.);
        float l = pow(pow(d.x, 3.2) + pow(d.y, 3.2), 1. / 3.2);
        if (l < f1) { f2 = f1; f1 = l; id = w; } else if (l < f2) f2 = l; }
      float edge = f2 - f1, own = h1(id + 7.);
      float h = smoothstep(.02, .42, edge); h = pow(h, .62) * (.82 + .18 * own) - .10 * (vn(vUv * 40., 40.) - .5) * h - .07 * (vn(vUv * 110., 110.) - .5) - .05 * smoothstep(.75, .9, vn(vUv * 64. + own * 9., 64.));
      gl_FragColor = vec4(h, own, edge, 1.); }`, {}, rough);
  draw(/* glsl */ `varying vec2 vUv; uniform sampler2D t; uniform float e;
    void main(){ vec4 c = texture2D(t, vUv); float x = texture2D(t, vUv + vec2(e, 0.)).r - texture2D(t, vUv - vec2(e, 0.)).r, y = texture2D(t, vUv + vec2(0., e)).r - texture2D(t, vUv - vec2(0., e)).r;
      gl_FragColor = vec4(x, y, c.r, c.g); }`, { t: { value: rough.texture }, e: { value: 1 / size } }, out);
  renderer.setRenderTarget(null);
  rough.dispose();
  out.texture.anisotropy = 8;
  return out.texture;
};

/** What the water in the street shows: the town, upside down, and softer the rougher the stone. */
export class Reflection {
  readonly target: THREE.WebGLRenderTarget;
  readonly matrix = new THREE.Matrix4();
  private readonly eye = new THREE.PerspectiveCamera();
  constructor(size: number) {
    this.target = new THREE.WebGLRenderTarget(size, Math.round(size * 0.56), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 });
  }
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, hide: THREE.Object3D[]): void {
    const e = this.eye, at = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), look = camera.getWorldDirection(new THREE.Vector3()).add(at);
    e.position.set(at.x, -at.y, at.z);
    e.up.set(0, -1, 0);
    e.lookAt(look.x, -look.y, look.z);
    e.near = camera.near; e.far = camera.far;
    e.updateMatrixWorld();
    e.projectionMatrix.copy(camera.projectionMatrix);
    // Nothing under the ground may be seen: the near side of the view is laid along it.
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.012).applyMatrix4(e.matrixWorldInverse), c = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), p = e.projectionMatrix.elements;
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(e.projectionMatrix).multiply(e.matrixWorldInverse);
    const q = new THREE.Vector4((Math.sign(c.x) + p[8]!) / p[0]!, (Math.sign(c.y) + p[9]!) / p[5]!, -1, (1 + p[10]!) / p[14]!);
    c.multiplyScalar(2 / c.dot(q));
    p[2] = c.x; p[6] = c.y; p[10] = c.z + 1; p[14] = c.w;
    e.projectionMatrixInverse.copy(e.projectionMatrix).invert();
    const seen = hide.map((o) => o.visible), auto = renderer.shadowMap.autoUpdate;
    hide.forEach((o) => { o.visible = false; });
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, e);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = auto;
    hide.forEach((o, i) => { o.visible = seen[i]!; });
  }
}

export const FIELD = -11.4;
/** The street, the pavement and the field, in one surface. */
export const ground = (renderer: THREE.WebGLRenderer, reflection: Reflection | null): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, color: 0xffffff });
  const stones = cobbles(renderer, 1024);
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { tStone: { value: stones }, tMirror: { value: reflection?.target.texture ?? null }, uMirror: { value: reflection?.matrix ?? new THREE.Matrix4() } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec4 vMirror; uniform mat4 uMirror;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xyz; vMirror = uMirror * vec4(vAt, 1.);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vAt; varying vec4 vMirror; uniform sampler2D tStone, tMirror;
        float gh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(gh(i), gh(i+vec2(1,0)), f.x), mix(gh(i+vec2(0,1)), gh(i+vec2(1,1)), f.x), f.y); }
        float fb(vec2 p){ return gn(p) * .5 + gn(p * 2.1 + 3.) * .27 + gn(p * 4.3 + 9.) * .15 + gn(p * 9.1) * .08; }
        float gWet; vec3 gSlope;`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec2 at = vAt.xz; float broad = fb(at * .33 + 5.), fine = fb(at * 6.);
        float field = smoothstep(-.35, .35, ${FIELD.toFixed(1)} - at.x + (broad - .5) * 2.4);
        field = max(field, smoothstep(.25, -.1, max(abs(at.x + 7.6) - 3.3, abs(at.y + 3.2) - 1.55) + (fine - .5) * .5));
        // Laid in arcs, as an old square is.
        vec2 lay = at + .5 * vec2(sin(at.y * .7), sin(at.x * .55)); vec4 s = texture2D(tStone, lay * .5);
        float moss = smoothstep(.5, .72, fb(at * .9 + 20.)) * (1. - smoothstep(.2, .55, s.b));
        vec3 stone = mix(vec3(.085, .082, .083), vec3(.19, .165, .145), s.a) * (.75 + .5 * fine) * mix(.2, 1., smoothstep(.05, .5, s.b));
        stone = mix(stone, vec3(.035, .05, .016), moss * .8);
        vec3 soil = mix(vec3(.05, .036, .022), vec3(.028, .036, .012), smoothstep(.35, .6, fb(at * 1.7))) * (.6 + .8 * fine);
        // Water lies where the street has sunk, and fills the joints first.
        float dip = fb(at * vec2(.42, .6) + 11.) + .16 * smoothstep(-4.4, -5.2, at.y);
        gWet = smoothstep(-.02, .10, (dip - .47) * 2.6 - (s.b - .35) * .42) * (1. - field);
        diffuseColor.rgb = mix(mix(stone, stone * .42, gWet), soil, field);
        gSlope = mix(vec3(-s.rg * 3.4, 1.), vec3(0., 0., 1.), gWet * .97);
        gSlope = mix(gSlope, vec3((gn(at * 23.) - .5) * .8, (gn(at * 23. + 7.) - .5) * .8, 1.), field);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float damp = smoothstep(.3, .62, broad) * .22;
        roughnessFactor = mix(mix(.62 - damp - .12 * s.a, .06, gWet), .95, field);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize((viewMatrix * vec4(normalize(vec3(gSlope.x, gSlope.z, gSlope.y)), 0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', reflection ? /* glsl */ `#include <emissivemap_fragment>
        if (field < .99 && vAt.y < .05) { vec2 uv = vMirror.xy / vMirror.w + gSlope.xy * vec2(.018, .05) * (1. - .9 * gWet);
          float see = max(dot(normalize(cameraPosition - vAt), vec3(0., 1., 0.)), 0.), fresnel = .03 + .97 * pow(1. - see, 4.2);
          vec3 back = textureLod(tMirror, uv, mix(4.6, .4, gWet)).rgb;
          totalEmissiveRadiance += clamp(back, 0., 12.) * fresnel * mix(.30 + damp, 1., gWet) * mix(smoothstep(.15, .6, s.b), 1., gWet) * (1. - field); }` : '#include <emissivemap_fragment>');
  };
  m.customProgramCacheKey = () => `ground${Boolean(reflection)}`;
  return m;
};
