// All sound is synthesised: fluorescent hum, store music that drifts further
// out of tune every day, night drone, footsteps, the manager's clicking, a
// heartbeat when something is close, the announcement chime, and voices.
const CHORDS = [
  [261.6, 329.6, 392.0], [220.0, 261.6, 329.6], [174.6, 220.0, 261.6], [196.0, 246.9, 293.7],
];

export class Sound {
  constructor() {
    this.volume = 0.9;
    this.beatAt = 0;
    this.beat = 0;
    this.heartAt = 0;
  }

  init() {
    if (this.ctx) return;
    const A = window.AudioContext || window.webkitAudioContext;
    const ctx = (this.ctx = new A());
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(ctx.destination);

    // a cheap echo so the store sounds big and empty
    this.verb = ctx.createDelay(1);
    this.verb.delayTime.value = 0.23;
    const fb = ctx.createGain(); fb.gain.value = 0.35;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    this.verb.connect(lp).connect(fb).connect(this.verb);
    const wet = ctx.createGain(); wet.gain.value = 0.5;
    lp.connect(wet).connect(this.master);

    // fluorescent hum
    this.hum = ctx.createGain();
    this.hum.gain.value = 0.025;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 500;
    for (const [freq, type, g] of [[120, 'sawtooth', 0.5], [240, 'sine', 0.4], [60, 'sine', 0.8]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
      const gg = ctx.createGain(); gg.gain.value = g;
      o.connect(gg).connect(f); o.start();
    }
    f.connect(this.hum).connect(this.master);

    // night drone
    this.drone = ctx.createGain();
    this.drone.gain.value = 0;
    for (const freq of [41.2, 41.9, 61.7]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
      o.connect(this.drone); o.start();
    }
    this.drone.connect(this.master);

    // store music bus
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.0;
    const mlp = ctx.createBiquadFilter(); mlp.type = 'lowpass'; mlp.frequency.value = 1400;
    this.musicBus.connect(mlp).connect(this.master);
    mlp.connect(this.verb);

    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  setNight(k) {
    if (!this.ctx) return;
    this.hum.gain.value = 0.025 * (1 - k) + 0.003;
    this.drone.gain.value = 0.09 * k;
    this.musicBus.gain.value = 0.05 * (1 - k);
  }

  // Soft store music. Each day it detunes a little more.
  music(time, day) {
    if (!this.ctx || this.musicBus.gain.value < 0.002 || time < this.beatAt) return;
    this.beatAt = time + 0.55;
    const chord = CHORDS[Math.floor(this.beat / 8) % CHORDS.length];
    const note = chord[[0, 1, 2, 1, 0, 2, 1, 2][this.beat % 8]];
    const wobble = (Math.random() - 0.5) * (day - 1) * 40; // cents
    const freq = note * Math.pow(2, wobble / 1200);
    this.tone(freq, 0, 0.9, 0.5, 'triangle', this.musicBus);
    if (this.beat % 8 === 0) this.tone(chord[0] / 2, 0, 3.5, 0.35, 'sine', this.musicBus);
    this.beat++;
  }

  // intensity 0..1: how close the nearest hunter is
  heart(time, intensity) {
    if (!this.ctx || intensity <= 0.02 || time < this.heartAt) return;
    this.heartAt = time + 60 / (60 + intensity * 90);
    this.tone(52, 0, 0.18, 0.5 * intensity);
    this.tone(48, 0.16, 0.2, 0.35 * intensity);
  }

  step(vol = 0.2, pan = 0, tone = 1) {
    if (!this.ctx || vol <= 0.002) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 380 * tone + Math.random() * 80; bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    src.connect(bp).connect(g).connect(p);
    p.connect(this.master);
    p.connect(this.verb);
    src.start(t, Math.random() * 0.5, 0.15);
  }

  click(vol, pan) {
    if (!this.ctx || vol <= 0.002) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(2200 + Math.random() * 600, t);
    o.frequency.exponentialRampToValueAtTime(300, t + 0.03);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    o.connect(g).connect(p);
    p.connect(this.master);
    p.connect(this.verb);
    o.start(t); o.stop(t + 0.06);
  }

  tone(freq, start, dur, vol, type = 'sine', dest = null) {
    const ctx = this.ctx, t = ctx.currentTime + start;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest || this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  chime() {
    if (!this.ctx) return;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      this.tone(f, i * 0.45, 1.6, 0.12);
      this.tone(f * 2, i * 0.45, 0.8, 0.03);
    });
  }

  sting() {
    if (!this.ctx) return;
    for (const f of [220, 233, 311, 466]) this.tone(f, 0, 1.4, 0.06, 'sawtooth');
    this.tone(55, 0, 2.0, 0.25);
  }

  pickup() {
    if (!this.ctx) return;
    this.tone(880, 0, 0.12, 0.05);
    this.tone(1320, 0.06, 0.15, 0.04);
  }

  eat() {
    if (!this.ctx) return;
    for (let i = 0; i < 3; i++) setTimeout(() => this.step(0.25, 0, 2.5), i * 140);
  }

  door() {
    if (!this.ctx) return;
    this.step(0.3, 0, 0.6);
    this.tone(140, 0, 0.25, 0.08, 'triangle');
  }

  death() {
    if (!this.ctx) return;
    for (const f of [110, 116, 155, 164]) this.tone(f, 0, 3, 0.12, 'sawtooth');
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
