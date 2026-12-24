import * as THREE from 'three';
import { cloudy } from './clad';
import { scans } from './sdf';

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
export const ground = (reflection: Reflection | null): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, color: 0xffffff });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { tStone: { value: scans.cobble!.d }, tRelief: { value: scans.cobble!.n }, tSoil: { value: scans.soil!.d }, tSoilRel: { value: scans.soil!.n }, tCloud: { value: cloudy }, tMirror: { value: reflection?.target.texture ?? null }, uMirror: { value: reflection?.matrix ?? new THREE.Matrix4() } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec4 vMirror; uniform mat4 uMirror;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xyz; vMirror = uMirror * vec4(vAt, 1.);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vAt; varying vec4 vMirror; uniform sampler2D tStone, tRelief, tSoil, tSoilRel, tCloud, tMirror;
        float gWet; vec3 gSlope;`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec2 at = vAt.xz; vec4 far4 = texture2D(tCloud, at * .021), mid = texture2D(tCloud, at * .083 + .3), near4 = texture2D(tCloud, at * .41); float broad = far4.g, fine = near4.a;
        float field = smoothstep(-.35, .35, ${FIELD.toFixed(1)} - at.x + (mid.b - .5) * 2.4);
        field = max(field, smoothstep(.25, -.1, max(abs(at.x + 7.6) - 3.3, abs(at.y + 3.2) - 1.55) + (near4.g - .5) * .5));
        // Laid in arcs, as an old square is; and in places it was laid again, another way round.
        vec2 lay = (at + .42 * vec2(sin(at.y * .7), sin(at.x * .55))) * .52, turned = vec2(lay.y, -lay.x) + .37; float again = smoothstep(.49, .51, mid.g + (near4.g - .5) * .12);
        vec2 dx = dFdx(lay), dy = dFdy(lay), tx = vec2(dx.y, -dx.x), ty = vec2(dy.y, -dy.x);
        vec3 stone = mix(textureGrad(tStone, lay, dx, dy).rgb, textureGrad(tStone, turned, tx, ty).rgb, again);
        vec3 r0 = textureGrad(tRelief, lay, dx, dy).xyz, r1 = textureGrad(tRelief, turned, tx, ty).xyz; vec2 s0 = (r0.xy * 2. - 1.) * vec2(1., -1.), s1 = (r1.xy * 2. - 1.) * vec2(1., -1.); s1 = vec2(-s1.y, s1.x);
        vec2 slope = mix(s0, s1, again); float shade = mix(r0.z, r1.z, again), up = smoothstep(.35, .95, shade);
        // Every street has its worn tracks, its oil, and moss where nobody walks.
        stone *= mix(vec3(.62, .60, .60), vec3(1.0, .94, .86), mid.a) * (.62 + .62 * broad); stone = mix(stone * stone * 1.5, stone, .62);
        float moss = smoothstep(.50, .72, mid.r * .6 + near4.b * .5) * (1. - up * .85) * smoothstep(.2, .5, abs(at.y + 1.4) * .25 + .1);
        stone = mix(stone, vec3(.030, .045, .012), moss * .85) * mix(.30, 1., up);
        vec2 so = at * .5; vec3 soil = texture2D(tSoil, so).rgb * vec3(.40, .50, .30) * (.45 + .9 * near4.g), sr = texture2D(tSoilRel, so).xyz; soil = mix(soil, soil * vec3(1.0, .72, .48) * .8, smoothstep(.55, .75, mid.b));
        // Water lies where the street has sunk, and fills the joints first.
        float dip = far4.r * .45 + mid.r * .42 + near4.r * .13 + .14 * smoothstep(-4.4, -5.2, at.y);
        gWet = smoothstep(-.02, .13, (dip - .535) * 2.4 - (up - .45) * .30) * (1. - field);
        diffuseColor.rgb = mix(mix(stone * .84, stone * .34, gWet), soil, field);
        gSlope = mix(vec3(slope * 1.25, 1.), vec3(0., 0., 1.), gWet * .975);
        gSlope = mix(gSlope, vec3((sr.xy * 2. - 1.) * vec2(1., -1.), 1.), field);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float damp = smoothstep(.3, .62, broad) * .16;
        roughnessFactor = mix(mix(.50 - damp - .14 * up + .2 * near4.b, .045, gWet), .9, field);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize((viewMatrix * vec4(normalize(vec3(gSlope.x, gSlope.z, gSlope.y)), 0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', reflection ? /* glsl */ `#include <emissivemap_fragment>
        if (field < .99 && vAt.y < .05) { vec2 uv = vMirror.xy / vMirror.w + gSlope.xy * vec2(.018, .05) * (1. - .9 * gWet);
          float see = max(dot(normalize(cameraPosition - vAt), vec3(0., 1., 0.)), 0.), fresnel = .03 + .97 * pow(1. - see, 4.2);
          vec3 back = textureLod(tMirror, uv, mix(4.6, .4, gWet)).rgb;
          totalEmissiveRadiance += clamp(back, 0., 12.) * fresnel * mix(.30 + damp, 1., gWet) * mix(up, 1., gWet) * (1. - field); }` : '#include <emissivemap_fragment>');
  };
  m.customProgramCacheKey = () => `ground2${Boolean(reflection)}`;
  return m;
};
