// Post-processing: bloom on lights and signs, then a horror pass for lens
// aberration, vignette, grain, and a red pulse with heavier distortion while
// something is chasing you.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

const HorrorShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    chase: { value: 0 },
    fear: { value: 0 },
    grain: { value: 0.05 },
    vignette: { value: 0.9 },
    dark: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float time, chase, fear, grain, vignette, dark;
    varying vec2 vUv;
    float rand(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      // a slight wobble when terrified
      uv += vec2(sin(uv.y * 30.0 + time * 6.0), cos(uv.x * 24.0 + time * 5.0)) * 0.0015 * fear;
      float r2 = dot(c, c);
      float ab = 0.0008 + chase * 0.006 + fear * 0.003;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + c * ab * 3.0).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - c * ab * 3.0).b;
      col *= 1.0 - r2 * (vignette + chase * 0.9 + dark * 0.6);
      float pulse = 0.6 + 0.4 * sin(time * 7.0);
      col = mix(col, col * vec3(1.25, 0.65, 0.62), chase * 0.3 * pulse);
      float g = rand(uv * vec2(time * 13.1, time * 7.7)) - 0.5;
      col += g * (grain + dark * 0.03);
      col *= 0.985 + 0.015 * sin(uv.y * 800.0 + time * 40.0) * (0.3 + dark);
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export function makePost(renderer, scene, camera) {
  const size = renderer.getSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // contact shadows under furniture and in corners (high quality only)
  const ao = new GTAOPass(scene, camera, size.x, size.y);
  ao.blendIntensity = 0.9;
  ao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.5, thickness: 1.5, scale: 1.25, samples: 12, distanceFallOff: 1 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 8 });
  ao.enabled = false;
  // light shafts and other see-through effects stay out of the depth it reads
  const hide = ao._overrideVisibility.bind(ao);
  ao._overrideVisibility = function () {
    hide();
    this.scene.traverse((o) => { if (o.userData.noAO && o.visible) { o.visible = false; this._visibilityCache.push(o); } });
  };
  composer.addPass(ao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.55, 0.5, 1.6);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const horror = new ShaderPass(HorrorShader);
  composer.addPass(horror);
  return {
    composer, bloom, horror, ao,
    setPixelRatio(pr) { composer.setPixelRatio(pr); },
    resize(w, h) { composer.setSize(w, h); bloom.resolution.set(w / 2, h / 2); },
    render(dt, { time, chase, fear, night }) {
      const u = horror.uniforms;
      u.time.value = time;
      u.chase.value += (chase - u.chase.value) * Math.min(1, dt * 3);
      u.fear.value += (fear - u.fear.value) * Math.min(1, dt * 2);
      u.dark.value = night;
      // by day the floor is bright: only real lights should bloom
      bloom.threshold = THREE.MathUtils.lerp(2.6, 1.3, night);
      bloom.strength = THREE.MathUtils.lerp(0.35, 0.7, night);
      composer.render(dt);
    },
  };
}
