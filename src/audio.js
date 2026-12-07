// All sound is synthesised: fluorescent hum, night drone, footsteps, the
// three-note chime before an announcement, and a sting when you are spotted.
export class Sound {
  init() {
    if (this.ctx) return;
    const A = window.AudioContext || window.webkitAudioContext;
    const ctx = (this.ctx = new A());
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(ctx.destination);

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

    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setNight(k) {
    if (!this.ctx) return;
    this.hum.gain.value = 0.025 * (1 - k) + 0.003;
    this.drone.gain.value = 0.09 * k;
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
    src.connect(bp).connect(g).connect(p).connect(this.master);
    src.start(t, Math.random() * 0.5, 0.15);
  }

  tone(freq, start, dur, vol, type = 'sine') {
    const ctx = this.ctx, t = ctx.currentTime + start;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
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

  eat() {
    if (!this.ctx) return;
    for (let i = 0; i < 3; i++) this.step(0.25, 0, 2.5);
  }

  death() {
    if (!this.ctx) return;
    for (const f of [110, 116, 155, 164]) this.tone(f, 0, 3, 0.12, 'sawtooth');
    this.hum.gain.value = 0;
    this.drone.gain.value = 0;
  }
}

export function announce(text) {
  if (!('speechSynthesis' in window)) return;
  setTimeout(() => {
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.85; u.pitch = 0.6; u.volume = 0.8;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }, 1600);
}
