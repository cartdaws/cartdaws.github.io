// One material for every solid surface in the store. Colours come from the
// vertices; this shader adds the detail no texture is needed for: grime and
// wear by world position, tile joints and polish on the floor, dirt creeping
// up walls, and shine where floors are polished.
import * as THREE from 'three';

const NOISE = /* glsl */ `
varying vec3 vWPos;
varying vec3 vWNormal;
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return vnoise(p) * 0.55 + vnoise(p * 2.03) * 0.3 + vnoise(p * 4.1) * 0.15; }
`;

export function surfaceMaterial() {
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 40, specular: 0x2a2a2a });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNormal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWNormal = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grime = mix(0.9, 1.05, fbm(vWPos * 1.7)) * mix(0.94, 1.03, vnoise(vWPos * 0.21));
        float isFloor = step(0.9, vWNormal.y) * step(vWPos.y, 0.02);
        float warm = smoothstep(0.07, 0.16, diffuseColor.r - diffuseColor.b);
        if (isFloor > 0.5 && warm > 0.5) {
          // wooden planks: staggered rows, each board its own tone, grain along it
          float row = floor(vWPos.z / 0.19);
          float off = hash3(vec3(row, 1.0, 7.0)) * 1.7;
          float seg = floor((vWPos.x + off) / 1.7);
          vec2 t = vec2(fract((vWPos.x + off) / 1.7), fract(vWPos.z / 0.19));
          float seam = max(1.0 - smoothstep(0.0, 0.006, t.x), 1.0 - smoothstep(0.0, 0.04, t.y));
          float tone = 0.86 + 0.2 * hash3(vec3(row, seg, 3.0));
          float grain = vnoise(vec3(vWPos.x * 2.5 + seg * 9.0, vWPos.z * 60.0, row));
          grime *= tone * (0.93 + 0.1 * grain) * (1.0 - seam * 0.3);
        } else if (isFloor > 0.5) {
          vec2 t = fract(vWPos.xz / 1.1666667);
          float joint = max(1.0 - smoothstep(0.0, 0.012, t.x), 1.0 - smoothstep(0.0, 0.012, t.y));
          grime *= 1.0 - joint * 0.16;
          grime *= 0.96 + 0.07 * vnoise(vec3(vWPos.xz * 11.0, 0.0));
          // scuffs along the walkways
          grime *= 1.0 - smoothstep(0.62, 0.8, vnoise(vec3(vWPos.x * 0.6, 0.0, vWPos.z * 3.0))) * 0.08;
        }
        float sat = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        if (isFloor < 0.5 && sat > 0.18) {
          vec3 q = vWPos * 140.0;
          float weave = sin(q.x + q.y) * sin(q.z - q.y);
          grime *= 0.97 + 0.04 * weave;
        }
        if (abs(vWNormal.y) < 0.5) grime *= mix(0.8, 1.0, smoothstep(0.0, 0.3, vWPos.y));
        if (vWNormal.y < -0.9) grime *= 0.85;
        diffuseColor.rgb *= grime;`)
      .replace('#include <specularmap_fragment>', `#include <specularmap_fragment>
        specularStrength = (step(0.9, vWNormal.y) * step(vWPos.y, 0.02)) > 0.5
          ? 0.9 * (0.6 + 0.4 * vnoise(vWPos * 3.0))
          : 0.18;`);
  };
  return m;
}
