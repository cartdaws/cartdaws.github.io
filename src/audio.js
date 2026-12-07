// Everything audible, synthesised: a music box, water, little voices, and later
// worse things.
export class Audio {
  constructor() { this.ctx = null; this.vol = 0.9; this.act = 1; this.nextNote = 0; this.step = 0; this.enabled = false; }

  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext;
      this.ctx = new C();
    } catch { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.vol; this.master.connect(c.destination);
    // a small room for everything to ring in
    this.verb = c.createConvolver();
    const len = c.sampleRate * 2.2, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
    this.verb.buffer = ir;
    this.wet = c.createGain(); this.wet.gain.value = 0.3;
    this.verb.connect(this.wet).connect(this.master);
    this.musicBus = c.createGain(); this.musicBus.gain.value = 0.0; this.musicBus.connect(this.master); this.musicBus.connect(this.verb);
    this.sfx = c.createGain(); this.sfx.gain.value = 1; this.sfx.connect(this.master); this.sfx.connect(this.verb);
    this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const nd = this.noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  }

  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  enable() { this.enabled = true; if (this.musicBus) this.musicBus.gain.setTargetAtTime(0.5, this.ctx.currentTime, 2); }
  setAct(a) { this.act = a; }

  tone(f, t, dur, vol, type = 'triangle', dest = this.sfx, slide = 0) {
    const c = this.ctx; const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(t, dur, vol, freq = 1000, q = 1, type = 'bandpass', attack = 0.005, dest = this.sfx) {
    const c = this.ctx; const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  // The music box. Same tune all game; it slows and sours as things go wrong.
  music(nightK = 0) {
    if (!this.ctx || !this.enabled) return;
    const c = this.ctx, now = c.currentTime;
    if (this.nextNote < now - 1) this.nextNote = now;
    const tune = [72, 76, 79, 76, 74, 77, 81, 77, 72, 76, 79, 84, 83, 79, 74, 0];
    const bass = [48, 0, 55, 0, 50, 0, 53, 0, 48, 0, 55, 0, 55, 0, 50, 0];
    const tempo = this.act === 1 ? 0.28 : this.act === 2 ? 0.42 : 0.2;
    while (this.nextNote < now + 0.3) {
      const i = this.step % tune.length;
      let n = tune[i];
      const detune = this.act === 2 ? (Math.random() - 0.5) * 0.6 - 0.25 * Math.floor(this.step / 16 % 4) : 0;
      if (n) {
        const f = 440 * 2 ** ((n - 69 + detune) / 12);
        this.tone(f, this.nextNote, this.act === 3 ? 0.25 : 1.2, 0.06 * (1 - nightK * 0.5), this.act === 3 ? 'square' : 'sine', this.musicBus);
        if (this.act !== 3) this.tone(f * 2, this.nextNote, 0.6, 0.015, 'sine', this.musicBus);
      }
      if (bass[i]) this.tone(440 * 2 ** ((bass[i] - 69 + detune) / 12), this.nextNote, 1.5, this.act === 3 ? 0.09 : 0.04, this.act === 3 ? 'sawtooth' : 'triangle', this.musicBus);
      if (this.act === 3) { // drums for the burning
        if (i % 4 === 0) this.tone(70, this.nextNote, 0.25, 0.4, 'sine', this.musicBus, 0.4);
        if (i % 4 === 2) this.noise(this.nextNote, 0.12, 0.15, 2500, 0.8);
      }
      this.nextNote += tempo; this.step++;
    }
  }

  at() { return this.ctx ? this.ctx.currentTime : 0; }
  water() { if (!this.ctx) return; const t = this.at(); this.noise(t, 0.18, 0.12, 2200 + Math.random() * 800, 2); this.tone(880 + Math.random() * 200, t, 0.1, 0.04, 'sine'); }
  pop() { if (!this.ctx) return; const t = this.at(); this.tone(600 + Math.random() * 300, t, 0.08, 0.1, 'sine', this.sfx, 2.2); }
  buy() { if (!this.ctx) return; const t = this.at(); this.tone(660, t, 0.12, 0.07); this.tone(990, t + 0.07, 0.18, 0.06); }
  chirp(sad = false) {
    if (!this.ctx) return; const t = this.at(); const f = 900 + Math.random() * 500;
    if (sad) { this.tone(f * 0.6, t, 0.5, 0.05, 'sine', this.sfx, 0.6); return; }
    this.tone(f, t, 0.07, 0.05, 'sine', this.sfx, 1.4); this.tone(f * 1.25, t + 0.08, 0.08, 0.05, 'sine', this.sfx, 1.3);
  }
  page() { if (!this.ctx) return; this.noise(this.at(), 0.25, 0.08, 3000, 0.7, 'highpass', 0.05); }
  crunch() {
    if (!this.ctx) return; const t = this.at();
    for (let i = 0; i < 5; i++) this.noise(t + i * 0.05, 0.08, 0.35, 700 + Math.random() * 900, 1.5);
    if (this.act >= 2) this.noise(t + 0.1, 0.6, 0.25, 300, 2, 'lowpass', 0.02);
  }
  squelch() { if (!this.ctx) return; const t = this.at(); this.noise(t, 0.25, 0.3, 400 + Math.random() * 300, 3, 'bandpass', 0.01); this.tone(120, t, 0.2, 0.15, 'sine', this.sfx, 0.5); }
  hit() { if (!this.ctx) return; const t = this.at(); this.noise(t, 0.12, 0.4, 1800, 1); this.tone(180, t, 0.12, 0.2, 'square', this.sfx, 0.5); }
  heart(v) { if (!this.ctx) return; const t = this.at(); this.tone(55, t, 0.18, 0.4 * v, 'sine', this.sfx, 0.6); this.tone(50, t + 0.2, 0.2, 0.3 * v, 'sine', this.sfx, 0.6); }
  scream() {
    if (!this.ctx) return; const t = this.at();
    for (const f of [520, 780, 1150, 1600]) this.tone(f, t, 1.4, 0.12, 'sawtooth', this.sfx, 0.6);
    this.noise(t, 1.3, 0.6, 2400, 0.7, 'bandpass', 0.02);
  }
  sting() { if (!this.ctx) return; const t = this.at(); for (const f of [110, 116.5, 155]) this.tone(f, t, 2.5, 0.12, 'sawtooth', this.sfx, 0.7); this.noise(t, 1.5, 0.3, 1500, 0.5); }
  glass() { if (!this.ctx) return; const t = this.at(); this.noise(t, 1.2, 0.8, 4000, 0.5, 'highpass', 0.001); for (let i = 0; i < 18; i++) this.tone(2500 + Math.random() * 4000, t + Math.random() * 0.6, 0.3, 0.05, 'sine'); }
  glitch() { if (!this.ctx) return; const t = this.at(); for (let i = 0; i < 12; i++) this.tone(100 + Math.random() * 2000, t + i * 0.04, 0.05, 0.12, 'square'); }
  silence(sec = 2) { if (this.musicBus) { this.musicBus.gain.cancelScheduledValues(this.ctx.currentTime); this.musicBus.gain.setValueAtTime(0, this.ctx.currentTime); this.musicBus.gain.setTargetAtTime(0.5, this.ctx.currentTime + sec, 1.5); } }
  burner(on) {
    if (!this.ctx) return;
    if (on && !this.burn) {
      const c = this.ctx; const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      const g = c.createGain(); g.gain.value = 0.25; s.connect(f).connect(g).connect(this.sfx); s.start();
      this.burn = { s, g };
    } else if (!on && this.burn) { this.burn.s.stop(); this.burn = null; }
  }
  roar() { if (!this.ctx) return; const t = this.at(); this.tone(60, t, 2.5, 0.5, 'sawtooth', this.sfx, 0.5); this.noise(t, 2.5, 0.5, 300, 0.6, 'lowpass', 0.2); }
}
