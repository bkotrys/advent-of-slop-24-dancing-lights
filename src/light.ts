import * as THREE from 'three';

// How light behaves here, changed in three's own shaders before any of them is built: shadows with soft edges,
// the lit ground giving colour back to what stands on it, and a mirror ball that is a point light with a pattern.

const chunk = THREE.ShaderChunk as Record<string, string>;

const flat = /* glsl */ `
  vec2 lpDisc(int i, int n, float phi){ float r = sqrt((float(i) + .5) / float(n)), a = float(i) * 2.39996323 + phi; return r * vec2(cos(a), sin(a)); }
  float lpNoise(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
  float getShadow(sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord){
    shadowCoord.xyz /= shadowCoord.w;
    shadowCoord.z += shadowBias;
    if (shadowCoord.x < 0. || shadowCoord.x > 1. || shadowCoord.y < 0. || shadowCoord.y > 1. || shadowCoord.z > 1.) return 1.;
    float phi = lpNoise(gl_FragCoord.xy) * 6.2831853, s = 0.;
    #ifdef HAIR
      for (int i = 0; i < 4; i++) s += step(shadowCoord.z - .0004, texture2D(shadowMap, shadowCoord.xy + lpDisc(i, 4, phi) * shadowRadius / shadowMapSize).r);
      return mix(1., s / 4., shadowIntensity * .8);
    #else
      for (int i = 0; i < 12; i++) s += step(shadowCoord.z, texture2D(shadowMap, shadowCoord.xy + lpDisc(i, 12, phi) * shadowRadius / shadowMapSize).r);
      return mix(1., s / 12., shadowIntensity);
    #endif
  }`;

/** Swaps one function of a shader, from its name to its closing bracket. */
const swap = (s: string, start: string, by: string): string => {
  const a = s.lastIndexOf(start);
  if (a < 0) throw new Error(`three's shader has changed: ${start}`);
  let i = s.indexOf('{', a), depth = 0;
  do { if (s[i] === '{') depth++; else if (s[i] === '}') depth--; i++; } while (depth);
  return s.slice(0, a) + by + s.slice(i);
};

chunk.shadowmap_pars_fragment = swap(chunk.shadowmap_pars_fragment!, 'float getShadow( sampler2D shadowMap', flat);

/** A point light whose decay is over 10 is a mirror ball, and what is over is how far it has turned. */
chunk.lights_pars_begin = swap(chunk.lights_pars_begin!, 'void getPointLightInfo(', /* glsl */ `
  void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
    vec3 lVector = pointLight.position - geometryPosition;
    light.direction = normalize( lVector );
    float lightDistance = length( lVector );
    light.color = pointLight.color;
    if (pointLight.decay > 9.) {
      vec3 d = -light.direction * mat3(viewMatrix);
      float lat = asin(clamp(d.y, -1., 1.)) * 7., row = floor(lat), n = max(3., floor(26. * cos((row + .5) / 7.))), lon = (atan(d.x, d.z) / 6.2831853 + .5 + (pointLight.decay - 10.) * (mod(row, 2.) < 1. ? 1. : .86)) * n;
      vec2 q = vec2(fract(lon) - .5, fract(lat) - .5);
      float id = fract(sin(dot(vec2(mod(floor(lon), n), row), vec2(12.9898, 78.233))) * 43758.5453);
      vec3 hue = .55 + .45 * cos(6.2831853 * (id + vec3(0., .33, .67)));
      light.color *= mix(vec3(1.), hue * 1.6, .75) * smoothstep(.34, .2, max(abs(q.x), abs(q.y))) * step(.18, id) / (1. + .012 * lightDistance * lightDistance);
    } else light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
    light.visible = ( light.color != vec3( 0.0 ) );
  }`);

// The pool of light on the ground is itself a lamp: it lights chins, bellies and walls from below, in its own colour.
chunk.lights_fragment_maps += /* glsl */ `
#if defined( STANDARD ) && defined( RE_IndirectDiffuse ) && NUM_SPOT_LIGHTS > 0
  { vec3 wp = cameraPosition - vViewPosition * mat3(viewMatrix), wn = normalize(geometryNormal * mat3(viewMatrix));
    vec3 sp = cameraPosition + spotLights[0].position * mat3(viewMatrix), sd = -spotLights[0].direction * mat3(viewMatrix);
    float run = sp.y / max(.2, -sd.y); vec3 pool = sp + sd * run; pool.z = max(pool.z, -5.); float wide = run * .3;
    vec3 to = pool + vec3(0., .05, 0.) - wp; float d2 = dot(to, to); to /= sqrt(d2 + 1e-4);
    float face = max(0., .3 + .7 * dot(wn, to));
    irradiance += spotLights[0].color * vec3(.30, .27, .24) * face * wide * wide / (d2 + wide * wide * 1.4) / (run * run) * step(.0, sp.y);
    // Whoever stands in the beam is lit a little from all sides, by the air in it.
    vec3 rel = wp - sp; float deep = dot(rel, sd), off = length(rel - sd * deep); irradiance += spotLights[0].color * smoothstep(deep * .32, deep * .17, off) * step(.1, deep) * .17 / max(1.5, deep * deep); }
#endif`;
