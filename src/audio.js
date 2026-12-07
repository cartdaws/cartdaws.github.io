// All sound is synthesised in the browser.
//  - 3D: every footstep, click and creak comes from where its maker stands
//    (HRTF panning), and sounds behind shelving are muffled.
//  - Space: a generated impulse response gives the store a long, cold reverb.
//  - Surfaces: concrete, wood and tile each sound different underfoot.
//  - Life: fluorescent hum, air handling, store music that detunes each day,
//    distant clanks, trolleys and doors, clerks humming the store jingle at
//    night, your own breathing, a heartbeat when something is close.

const CHORDS = [
  [261.6, 329.6, 392.0], [220.0, 261.6, 329.6], [174.6, 220.0, 261.6], [196.0, 246.9, 293.7],
];
const JINGLE = [392.0, 329.6, 349.2, 293.7, 392.0, 440.0, 392.0, 0];

const SURFACE = {
  concrete: { body: 520, q: 1.1, click: 2400, thud: 85, tok: 0 },
  wood: { body: 320, q: 1.6, click: 1800, thud: 110, tok: 170 },
  tile: { body: 900, q: 1.3, click: 3600, thud: 95, tok: 0 },
};

export class Sound {
  constructor() {
    this.volume = 0.9;
    this.beatAt = 0; this.beat = 0;
    this.heartAt = 0; this.breathAt = 0; this.ambAt = 4;
  }

  init() {
    if (this.ctx) return;
    const A = window.AudioContext || window.webkitAudioContext;
    const ctx = (this.ctx = new A());
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(comp);

    // reverb from a generated impulse response
    const len = Math.floor(ctx.sampleRate * 2.8);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        lp += ((Math.random() * 2 - 1) - lp) * (0.5 - t * 0.4); // darker as it decays
        d[i] = lp * Math.pow(1 - t, 3.2) * (i < ctx.sampleRate * 0.08 && Math.random() < 0.004 ? 4 : 1);
      }
    }
    this.verb = ctx.createConvolver();
    this.verb.buffer = ir;
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.4;
    this.verb.connect(this.wet).connect(this.master);

    const nlen = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, nlen, ctx.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nlen; i++) nd[i] = Math.random() * 2 - 1;

    // fluorescent hum
    this.hum = ctx.createGain();
    this.hum.gain.value = 0.02;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 600;
    for (const [freq, type, g] of [[120, 'sawtooth', 0.5], [240, 'sine', 0.35], [60, 'sine', 0.8], [180, 'triangle', 0.15]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
      const gg = ctx.createGain(); gg.gain.value = g;
      o.connect(gg).connect(f); o.start();
    }
    f.connect(this.hum).connect(this.master);

    // air handling: a constant low rush
    const air = ctx.createBufferSource();
    air.buffer = this.noise; air.loop = true;
    const af = ctx.createBiquadFilter(); af.type = 'lowpass'; af.frequency.value = 260;
    this.air = ctx.createGain(); this.air.gain.value = 0.05;
    air.connect(af).connect(this.air).connect(this.master);
    air.start();

    // night drone
    this.drone = ctx.createGain();
    this.drone.gain.value = 0;
    for (const freq of [41.2, 41.9, 61.7, 82.8]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
      o.connect(this.drone); o.start();
    }
    this.drone.connect(this.master);

    // store music bus
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.0;
    const mlp = ctx.createBiquadFilter(); mlp.type = 'lowpass'; mlp.frequency.value = 1400;
    this.musicBus.connect(mlp);
    mlp.connect(this.master);
    mlp.connect(this.verb);
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  setNight(k) {
    if (!this.ctx) return;
    this.hum.gain.value = 0.02 * (1 - k) + 0.003;
    this.drone.gain.value = 0.08 * k;
    this.musicBus.gain.value = 0.05 * (1 - k);
  }

  // Put the listener where the camera is.
  listen(cam) {
    if (!this.ctx) return;
    const L = this.ctx.listener, t = this.ctx.currentTime;
    const p = cam.position;
    const fwd = { x: -Math.sin(cam.rotation.y), z: -Math.cos(cam.rotation.y) };
    if (L.positionX) {
      L.positionX.setValueAtTime(p.x, t); L.positionY.setValueAtTime(p.y, t); L.positionZ.setValueAtTime(p.z, t);
      L.forwardX.setValueAtTime(fwd.x, t); L.forwardY.setValueAtTime(0, t); L.forwardZ.setValueAtTime(fwd.z, t);
      L.upX.setValueAtTime(0, t); L.upY.setValueAtTime(1, t); L.upZ.setValueAtTime(0, t);
    } else {
      L.setPosition(p.x, p.y, p.z);
      L.setOrientation(fwd.x, 0, fwd.z, 0, 1, 0);
    }
  }

  // A chain for one sound at a place: muffle (if behind something) -> 3D pan -> dry + reverb.
  at(x, y, z, occluded = false, wet = 0.6) {
    const ctx = this.ctx;
    const muffle = ctx.createBiquadFilter();
    muffle.type = 'lowpass';
    muffle.frequency.value = occluded ? 650 : 18000;
    const pan = ctx.createPanner();
    pan.panningModel = 'HRTF';
    pan.distanceModel = 'inverse';
    pan.refDistance = 1.5; pan.rolloffFactor = 1.3; pan.maxDistance = 60;
    if (pan.positionX) { pan.positionX.value = x; pan.positionY.value = y; pan.positionZ.value = z; }
    else pan.setPosition(x, y, z);
    muffle.connect(pan);
    pan.connect(this.master);
    this._lastPanner = pan;
    const send = ctx.createGain(); send.gain.value = occluded ? wet * 1.4 : wet;
    pan.connect(send).connect(this.verb);
    return muffle;
  }

  // building blocks
  burst(dest, t, { type = 'bandpass', freq = 500, q = 1, dur = 0.08, vol = 0.2, attack = 0.004, offset } = {}) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const fl = ctx.createBiquadFilter();
    fl.type = type; fl.frequency.value = freq; fl.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl).connect(g).connect(dest);
    src.start(t, offset ?? Math.random() * 1.5, dur + 0.05);
  }

  ping(dest, t, freq, dur, vol, type = 'sine', slide = 0) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
  }

  footstep(dest, surface, vol, tone) {
    const s = SURFACE[surface] || SURFACE.concrete, t = this.ctx.currentTime;
    const v = 0.9 + Math.random() * 0.2;
    this.burst(dest, t, { type: 'highpass', freq: s.click * tone, q: 0.7, dur: 0.02, vol: vol * 0.5 * v, attack: 0.001 });
    this.burst(dest, t, { freq: s.body * tone * v, q: s.q, dur: 0.09, vol: vol * v });
    this.ping(dest, t, s.thud * tone, 0.07, vol * 0.6);
    if (s.tok) this.ping(dest, t + 0.004, s.tok * tone * v, 0.09, vol * 0.35, 'triangle');
  }

  // your own feet
  step(surface, vol) {
    if (!this.ctx || vol <= 0.002) return;
    const g = this.ctx.createGain();
    g.connect(this.master);
    const send = this.ctx.createGain(); send.gain.value = 0.35;
    g.connect(send).connect(this.verb);
    this.footstep(g, surface, vol, 1.15);
  }

  step3d(x, z, tone, surface, occluded) {
    if (!this.ctx) return;
    this.footstep(this.at(x, 0.1, z, occluded), surface, 0.55, tone * 1.6);
  }

  click3d(x, y, z, occluded) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.at(x, y, z, occluded, 0.8);
    this.ping(d, t, 2400 + Math.random() * 800, 0.035, 0.35, 'square', 0.15);
    this.ping(d, t + 0.05, 1800 + Math.random() * 400, 0.03, 0.2, 'square', 0.2);
  }

  creak3d(x, z, occluded) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.at(x, 1.0, z, occluded);
    const f = 500 + Math.random() * 500;
    this.ping(d, t, f, 0.22, 0.12, 'sawtooth', 1.6 + Math.random());
    this.burst(d, t, { freq: 1400, q: 6, dur: 0.18, vol: 0.12 });
  }

  shatter3d(x, z) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.at(x, 0.2, z, false, 0.9);
    this.burst(d, t, { type: 'highpass', freq: 2500, q: 0.5, dur: 0.35, vol: 0.9, attack: 0.001 });
    this.burst(d, t, { freq: 900, q: 1, dur: 0.12, vol: 0.6, attack: 0.001 });
    for (let i = 0; i < 7; i++) this.ping(d, t + Math.random() * 0.25, 2500 + Math.random() * 4000, 0.25, 0.08);
  }

  // A clerk humming the store jingle. One handle per clerk; set() every frame.
  attachHum() {
    if (!this.ctx) return null;
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 300;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.5;
    const lfoG = ctx.createGain(); lfoG.gain.value = 6;
    lfo.connect(lfoG).connect(o.frequency);
    const formant = ctx.createBiquadFilter(); formant.type = 'bandpass'; formant.frequency.value = 650; formant.Q.value = 2;
    const g = ctx.createGain(); g.gain.value = 0;
    const muffle = this.at(0, 1.9, 0, false, 0.8);
    const panner = this._lastPanner;
    o.connect(formant).connect(g).connect(muffle);
    o.start(); lfo.start();
    let note = 0, noteAt = 0;
    return {
      set: (x, z, gain, occluded, time) => {
        const t = ctx.currentTime;
        if (panner.positionX) { panner.positionX.setTargetAtTime(x, t, 0.05); panner.positionZ.setTargetAtTime(z, t, 0.05); }
        else panner.setPosition(x, 1.9, z);
        muffle.frequency.setTargetAtTime(occluded ? 600 : 9000, t, 0.1);
        g.gain.setTargetAtTime(gain * 0.09, t, 0.3);
        if (time > noteAt) {
          noteAt = time + 0.62;
          const f = JINGLE[note++ % JINGLE.length];
          if (f) o.frequency.setTargetAtTime(f * 0.5 * (1 + (Math.random() - 0.5) * 0.02), t, 0.04);
          g.gain.setTargetAtTime(f ? gain * 0.09 : 0, t, 0.05);
        }
      },
      stop: () => { g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); setTimeout(() => { o.stop(); lfo.stop(); }, 600); },
    };
  }

  // Random things happening somewhere else in the store.
  ambience(time, night, px, pz) {
    if (!this.ctx || time < this.ambAt) return;
    this.ambAt = time + 3 + Math.random() * (night ? 6 : 9);
    const a = Math.random() * Math.PI * 2, r = 16 + Math.random() * 18;
    const x = px + Math.sin(a) * r, z = pz + Math.cos(a) * r;
    const d = this.at(x, 1 + Math.random() * 2, z, true, 1.2);
    const t = this.ctx.currentTime;
    const roll = Math.random();
    if (roll < 0.25) { // metal clank
      for (const f of [310, 470, 820, 1290]) this.ping(d, t, f * (0.9 + Math.random() * 0.2), 1.2 + Math.random(), 0.06);
    } else if (roll < 0.45) { // trolley rolling
      for (let i = 0; i < 14; i++) this.burst(d, t + i * 0.09 + Math.random() * 0.03, { freq: 1200, q: 3, dur: 0.05, vol: 0.12 });
    } else if (roll < 0.6) { // door far away
      this.ping(d, t, 55, 0.6, 0.5); this.burst(d, t, { type: 'lowpass', freq: 300, dur: 0.4, vol: 0.5 });
    } else if (roll < 0.75 && night) { // someone running, far off
      for (let i = 0; i < 8; i++) this.footstep(d, 'concrete', 0.4, 1.4);
    } else if (roll < 0.88 && night) { // a whisper
      for (let i = 0; i < 5; i++) this.burst(d, t + i * 0.13, { freq: 2200 + Math.random() * 1500, q: 4, dur: 0.12, vol: 0.06 });
    } else { // the building settling
      this.ping(d, t, 90 + Math.random() * 60, 1.5, 0.12, 'sawtooth', 0.7);
    }
  }

  // Soft store music. Each day it detunes a little more.
  music(time, day) {
    if (!this.ctx || this.musicBus.gain.value < 0.002 || time < this.beatAt) return;
    this.beatAt = time + 0.55;
    const chord = CHORDS[Math.floor(this.beat / 8) % CHORDS.length];
    const note = chord[[0, 1, 2, 1, 0, 2, 1, 2][this.beat % 8]];
    const wobble = (Math.random() - 0.5) * (day - 1) * 45;
    const t = this.ctx.currentTime;
    this.ping(this.musicBus, t, note * Math.pow(2, wobble / 1200), 0.9, 0.5, 'triangle');
    if (this.beat % 8 === 0) this.ping(this.musicBus, t, chord[0] / 2, 3.5, 0.35);
    this.beat++;
  }

  heart(time, intensity) {
    if (!this.ctx || intensity <= 0.02 || time < this.heartAt) return;
    this.heartAt = time + 60 / (60 + intensity * 90);
    const t = this.ctx.currentTime;
    this.ping(this.master, t, 52, 0.18, 0.5 * intensity);
    this.ping(this.master, t + 0.16, 46, 0.2, 0.35 * intensity);
  }

  // Your breathing: exhaustion, or holding still while something is near.
  breathe(time, intensity) {
    if (!this.ctx || intensity <= 0.05 || time < this.breathAt) return;
    const period = 2.2 - intensity * 1.3;
    this.breathAt = time + period;
    const t = this.ctx.currentTime;
    this.burst(this.master, t, { freq: 1100, q: 0.8, dur: period * 0.4, vol: 0.05 * intensity, attack: period * 0.2 });
    this.burst(this.master, t + period * 0.45, { freq: 700, q: 0.8, dur: period * 0.45, vol: 0.06 * intensity, attack: period * 0.1 });
  }

  tone(freq, start, dur, vol, type = 'sine') {
    this.ping(this.master, this.ctx.currentTime + start, freq, dur, vol, type);
  }

  chime() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      this.ping(this.master, t + i * 0.45, f, 1.6, 0.12);
      this.ping(this.verb, t + i * 0.45, f, 1.6, 0.1);
      this.ping(this.master, t + i * 0.45, f * 2, 0.8, 0.03);
    });
  }

  sting() {
    if (!this.ctx) return;
    for (const f of [220, 233, 311, 466]) this.tone(f, 0, 1.4, 0.06, 'sawtooth');
    this.tone(55, 0, 2.0, 0.3);
    this.burst(this.verb, this.ctx.currentTime, { type: 'highpass', freq: 3000, dur: 0.6, vol: 0.3 });
  }

  pickup() { if (this.ctx) { this.tone(880, 0, 0.12, 0.05); this.tone(1320, 0.06, 0.15, 0.04); } }
  eat() { if (this.ctx) for (let i = 0; i < 3; i++) setTimeout(() => this.burst(this.master, this.ctx.currentTime, { freq: 1600, q: 2, dur: 0.07, vol: 0.12 }), i * 150); }
  // A regular, screaming. Loud, wet, everywhere.
  scream3d(x, z) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.at(x, 1.6, z, false, 0.95);
    for (const f of [540, 790, 1170, 1610]) {
      this.ping(d, t, f * 0.8, 0.25, 0.09, 'sawtooth', 1.25);
      this.ping(d, t + 0.2, f, 1.6, 0.12, 'sawtooth', 0.62);
    }
    this.burst(d, t + 0.15, { freq: 2600, q: 0.7, dur: 1.5, vol: 0.55, attack: 0.03 });
    this.burst(this.master, t, { type: 'lowpass', freq: 120, q: 0.5, dur: 0.6, vol: 0.4, attack: 0.01 });
  }
  // A hammer on chipboard, and the screw going in.
  hammer() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, d = this.master;
    this.burst(d, t, { freq: 320, q: 1.4, dur: 0.09, vol: 0.9, attack: 0.001 });
    this.burst(d, t, { type: 'highpass', freq: 2200, q: 0.7, dur: 0.04, vol: 0.35, attack: 0.001 });
    this.ping(d, t, 95, 0.18, 0.25, 'sine', -0.4);
  }
  // A part box: cardboard scrape and a thud.
  box() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.burst(this.master, t, { freq: 900, q: 0.5, dur: 0.3, vol: 0.18, attack: 0.05 });
    this.ping(this.master, t + 0.25, 80, 0.25, 0.3, 'sine', -0.3);
    this.tone(660, 0.3, 0.2, 0.05); this.tone(990, 0.42, 0.3, 0.05);
  }
  door() { if (this.ctx) { this.footstep(this.master, 'wood', 0.5, 0.6); this.tone(140, 0, 0.25, 0.08, 'triangle'); } }
  flashClick() { if (this.ctx) this.burst(this.master, this.ctx.currentTime, { type: 'highpass', freq: 3000, dur: 0.02, vol: 0.2, attack: 0.001 }); }
  throwWhoosh() { if (this.ctx) this.burst(this.master, this.ctx.currentTime, { freq: 600, q: 0.6, dur: 0.25, vol: 0.12, attack: 0.08 }); }

  death() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const f of [110, 116, 155, 164]) this.ping(this.master, t, f, 3, 0.12, 'sawtooth', 0.5);
    this.burst(this.master, t, { type: 'bandpass', freq: 1800, q: 0.6, dur: 1.2, vol: 0.7, attack: 0.01 });
    this.ping(this.master, t, 900, 1.0, 0.25, 'sawtooth', 0.3);
    this.hum.gain.value = 0;
    this.drone.gain.value = 0;
    this.musicBus.gain.value = 0;
  }
}

// Voices use the browser's speech synthesis. Announcements win over staff.
let paBusyUntil = 0;
export function announce(text, delay = 1600) {
  if (!('speechSynthesis' in window)) return;
  paBusyUntil = performance.now() + delay + text.length * 80;
  setTimeout(() => {
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.85; u.pitch = 0.6; u.volume = 0.8;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }, delay);
}

export function staffVoice(text, volume) {
  if (!('speechSynthesis' in window) || performance.now() < paBusyUntil || speechSynthesis.speaking) return;
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.7; u.pitch = 0.1; u.volume = Math.max(0.15, Math.min(1, volume));
  speechSynthesis.speak(u);
}
