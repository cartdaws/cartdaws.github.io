// After the picture is drawn (graphics card, best setting only): soft shadows where things meet (ambient occlusion),
// a glow round bright lights, then tone and colour, and a gentle darkening at the edges, as a camera would.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// the last touch, on the finished (display) picture: a slight S-curve, a hint of warmth, the edges a little darker
const Grade = {
  uniforms: { tDiffuse: { value: null }, vig: { value: 0.24 }, warm: { value: 0.02 }, sat: { value: 1.1 }, con: { value: 0.14 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float vig, warm, sat, con; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, sat);
      c = mix(c, c * c * (3.0 - 2.0 * c), con);
      c += vec3(warm, warm * 0.4, -warm * 0.6) * (1.0 - l);
      vec2 d = vUv - 0.5; c *= 1.0 - vig * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

export function makePost(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const comp = new EffectComposer(renderer, rt);
  const rp = new RenderPass(scene, camera); comp.addPass(rp);
  const ao = new GTAOPass(scene, camera, size.x, size.y);
  ao.blendIntensity = 0.9;
  ao.updateGtaoMaterial({ radius: 0.42, distanceExponent: 1.6, thickness: 0.5, scale: 1, samples: 16, distanceFallOff: 0.6 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 10, normalPhi: 0.5, radius: 8, rings: 3, samples: 16 });
  // (things with no solid surface, sprites, sparkles and glass, are left out when working out the shading, or they'd show as dark shapes)
  let skip = [], skipT = 0;
  const aoRender = ao.render.bind(ao);
  ao.render = (...args) => {
    if ((skipT -= 1) <= 0) { skipT = 120; skip = []; ao.scene.traverseVisible((o) => { if (o.isSprite || o.isPoints || o.isLine || (o.isMesh && o.material && (Array.isArray(o.material) ? o.material.some((m) => m.transparent) : o.material.transparent))) skip.push(o); }); }
    for (const o of skip) o.visible = false;
    try { aoRender(...args); } finally { for (const o of skip) o.visible = true; }
  };
  comp.addPass(ao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.18, 0.4, 2.0); comp.addPass(bloom);
  comp.addPass(new OutputPass());
  const grade = new ShaderPass(Grade); comp.addPass(grade);
  return {
    comp, ao, bloom, grade,
    set(sc, cam) { rp.scene = sc; rp.camera = cam; ao.scene = sc; ao.camera = cam; skipT = 0; },
    resize(w, h) { comp.setSize(w, h); },
    render(dt) { comp.render(dt); },
  };
}
