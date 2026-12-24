import * as THREE from 'three';
import { air } from './sdf';

/** The way to the moon that is seen. The one that throws shadows stands higher. */
export const MOON = new THREE.Vector3(-0.34, 0.2, -1).normalize();

/** Stars, a moon with its seas, and thin cloud lit from behind. */
export const sky = (): THREE.Mesh => {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...air, uMoon: { value: MOON } },
    vertexShader: 'varying vec3 vWay; void main(){ vWay = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */ `varying vec3 vWay; uniform vec3 uMoon; uniform float uLife;
      float h(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
        return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
      float f(vec3 p){ return n(p) * .5 + n(p * 2.03 + 1.) * .26 + n(p * 4.1 + 2.) * .14 + n(p * 8.3 + 5.) * .07 + n(p * 17. + 5.) * .035; }
      void main(){
        vec3 d = normalize(vWay); float up = max(d.y, 0.), near = max(dot(d, uMoon), 0.);
        vec3 c = mix(vec3(.020, .032, .058), vec3(.0025, .0048, .0125), smoothstep(0., .5, up));
        c += vec3(.030, .042, .062) * pow(near, 14.) + vec3(.10, .12, .15) * pow(near, 220.);
        // Stars, some of them blue, some of them warm, all of them unsteady.
        vec3 g = d * 190., cell = floor(g); float s = h(cell), far = length(fract(g) - .5 - .3 * (vec3(h(cell + 1.), h(cell + 2.), h(cell + 3.)) - .5));
        float star = step(.9935, s) * smoothstep(.17, .0, far) * (.4 + .6 * pow(h(cell + 9.), 3.) * 4.) * (.75 + .25 * sin(uLife * (2. + 5. * h(cell + 4.)) + s * 900.));
        vec3 side = normalize(cross(uMoon, vec3(0., 1., 0.))), over = cross(side, uMoon); vec2 q = vec2(dot(d, side), dot(d, over)) / .036; float r = length(q);
        float disc = smoothstep(1.02, .97, r);
        c += star * mix(vec3(.7, .85, 1.3), vec3(1.3, 1., .7), h(cell + 6.)) * .55 * smoothstep(.0, .12, up) * (1. - disc);
        if (r < 1.05) { vec3 b = vec3(q, sqrt(max(0., 1. - r * r))); float seas = f(b * 1.7 + 4.), pits = f(b * 7.);
          c = mix(c, vec3(1.15, 1.08, .94) * (.45 + .75 * smoothstep(.62, .36, seas)) * (.75 + .5 * pits) * (.82 + .18 * b.z) * 1.25, disc); }
        vec3 w = vec3(d.x, d.y * 2.6, d.z) / (d.y + .28) + vec3(uLife * .004, 0., 0.); float cloud = smoothstep(.46, .76, f(w * 1.5)) * smoothstep(.015, .10, d.y);
        vec3 lit = vec3(.012, .018, .030) + vec3(.55, .60, .68) * pow(near, 90.) + vec3(.055, .07, .095) * pow(near, 9.);
        c = mix(c, lit, cloud * .82);
        gl_FragColor = vec4(c, 1.); }`,
  });
  const made = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m);
  made.frustumCulled = false;
  made.renderOrder = 9;
  return made;
};
