// Everything audible, synthesised: a cheerful little tune, the hum of the chairs,
// the wind outside, and the noises things make.
export class Audio {
  constructor() { this.ctx = null; this.vol = 0.9; this.act = 1; this.next = 0; this.step = 0; this.mode = 'hub'; }

  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.vol; this.master.connect(c.destination);
    this.verb = c.createConvolver();
    const len = c.sampleRate * 2.6, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
    this.verb.buffer = ir;
    this.wet = c.createGain(); this.wet.gain.value = 0.35; this.verb.connect(this.wet).connect(this.master);
    this.music = c.createGain(); this.music.gain.value = 0.5; this.music.connect(this.master); this.music.connect(this.verb);
    this.sfx = c.createGain(); this.sfx.connect(this.master); this.sfx.connect(this.verb);
    this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const nd = this.noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    // the deep hum under everything downstairs
    this.drone = c.createGain(); this.drone.gain.value = 0; this.drone.connect(this.master);
    for (const f of [41, 61.5, 82.3]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = c.createGain(); g.gain.value = 0.18; o.connect(g).connect(this.drone); o.start(); this.droneOsc = o; }
    const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; const ng = c.createGain(); ng.gain.value = 0.15; n.connect(lp).connect(ng).connect(this.drone); n.start();
    // the chairs' hum, louder the nearer you are to one that's working
    this.hum = c.createGain(); this.hum.gain.value = 0; this.hum.connect(this.master);
    const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 520; hf.connect(this.hum);
    for (const f of [110, 165.5, 221]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = c.createGain(); g.gain.value = 0.05; o.connect(g).connect(hf); o.start(); }
    const lfo = c.createOscillator(); lfo.frequency.value = 3.2; const lg = c.createGain(); lg.gain.value = 120; lfo.connect(lg).connect(hf.frequency); lfo.start();
    // wind, outdoors
    this.wind = c.createGain(); this.wind.gain.value = 0; this.wind.connect(this.master);
    const wn = c.createBufferSource(); wn.buffer = this.noiseBuf; wn.loop = true; const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 420; wf.Q.value = 0.5;
    const wl = c.createOscillator(); wl.frequency.value = 0.13; const wlg = c.createGain(); wlg.gain.value = 220; wl.connect(wlg).connect(wf.frequency); wl.start();
    wn.connect(wf).connect(this.wind); wn.start();
  }
  setHum(v) { if (this.hum) this.hum.gain.setTargetAtTime(v * 0.16, this.ctx.currentTime, 0.3); }
  setWind(v) { if (this.wind) this.wind.gain.setTargetAtTime(v * 0.1, this.ctx.currentTime, 0.8); }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  setMode(m) {
    this.mode = m; if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.drone.gain.setTargetAtTime(m === 'floor' ? 0.5 : 0, t, 1.2);
    this.music.gain.setTargetAtTime(m === 'floor' ? (this.act >= 3 ? 0.45 : 0.12) : 0.5, t, 1.2);
  }
  at() { return this.ctx ? this.ctx.currentTime : 0; }
  tone(f, t, dur, vol, type = 'triangle', dest = this.sfx, slide = 0) {
    const c = this.ctx, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(t, dur, vol, freq = 1000, q = 1, type = 'bandpass', attack = 0.005) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  // the clinic's jingle. It goes wrong later.
  tick(night = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.next < now - 1) this.next = now;
    const tune = [72, 76, 79, 76, 77, 74, 72, 0, 74, 77, 81, 79, 76, 72, 74, 0, 72, 76, 79, 84, 81, 79, 77, 0, 76, 74, 72, 74, 76, 72, 72, 0];
    const tempo = this.act === 1 ? 0.33 : this.act === 2 ? 0.5 : 0.18;
    while (this.next < now + 0.3) {
      const i = this.step % tune.length;
      const sour = this.act === 2 ? (Math.random() - 0.5) * 0.7 - 0.3 * (Math.floor(this.step / 16) % 3) : 0;
      if (tune[i]) {
        const f = 440 * 2 ** ((tune[i] - 69 + sour - (this.act >= 3 ? 12 : 0)) / 12);
        this.tone(f, this.next, this.act >= 3 ? 0.2 : 1.1, 0.05 * (night ? 0.6 : 1), this.act >= 3 ? 'square' : 'sine', this.music);
        if (this.act < 3) this.tone(f * 2, this.next, 0.5, 0.012, 'sine', this.music);
      }
      if (this.act >= 3) { if (i % 4 === 0) this.tone(65, this.next, 0.3, 0.45, 'sine', this.music, 0.4); if (i % 4 === 2) this.noise(this.next, 0.1, 0.12, 3000, 0.8); }
      else if (i % 4 === 0) this.tone(440 * 2 ** (([48, 53, 55, 48][Math.floor(i / 8) % 4] - 69 + sour) / 12), this.next, 1.4, 0.035, 'triangle', this.music);
      this.next += tempo; this.step++;
    }
  }

  pick(combo = 0) { if (!this.ctx) return; const t = this.at(); this.tone(880 * 2 ** (Math.min(combo, 12) / 12), t, 0.15, 0.06, 'sine'); this.tone(1320 * 2 ** (Math.min(combo, 12) / 12), t + 0.03, 0.1, 0.03, 'sine'); }
  amber() { if (!this.ctx) return; const t = this.at(); this.tone(523, t, 0.25, 0.08); this.tone(784, t + 0.06, 0.3, 0.07); }
  buy() { if (!this.ctx) return; const t = this.at(); this.tone(660, t, 0.12, 0.07); this.tone(990, t + 0.07, 0.18, 0.06); }
  no() { if (!this.ctx) return; this.tone(180, this.at(), 0.15, 0.08, 'square'); }
  page() { if (!this.ctx) return; this.noise(this.at(), 0.25, 0.08, 3000, 0.7, 'highpass', 0.05); }
  step2() { if (!this.ctx) return; this.noise(this.at(), 0.08, 0.04, 500 + Math.random() * 200, 1.5); }
  drip() { if (!this.ctx) return; const t = this.at(); this.tone(1400 + Math.random() * 800, t, 0.12, 0.03, 'sine', this.sfx, 0.5); }
  giggle() { if (!this.ctx) return; const t = this.at(); for (let i = 0; i < 5; i++) this.tone(900 + Math.random() * 300 - i * 40, t + i * 0.08, 0.07, 0.025, 'sine', this.sfx, 1.2); }
  heart(v) { if (!this.ctx) return; const t = this.at(); this.tone(55, t, 0.18, 0.5 * v, 'sine', this.sfx, 0.6); this.tone(50, t + 0.2, 0.2, 0.35 * v, 'sine', this.sfx, 0.6); }
  scream() { if (!this.ctx) return; const t = this.at(); for (let i = 0; i < 4; i++) this.tone(500 + i * 170 + Math.random() * 60, t, 1.0, 0.16, 'sawtooth', this.sfx, 1.5); this.noise(t, 1.0, 0.5, 2400, 0.6); }
  squelch() { if (!this.ctx) return; const t = this.at(); this.noise(t, 0.25, 0.3, 380 + Math.random() * 300, 3, 'bandpass', 0.01); this.tone(130, t, 0.18, 0.15, 'sine', this.sfx, 0.5); this.tone(1200 + Math.random() * 400, t, 0.15, 0.03, 'sine', this.sfx, 1.6); }
  swing() { if (!this.ctx) return; this.noise(this.at(), 0.15, 0.15, 1400, 1.2, 'bandpass', 0.03); }
  boom() { if (!this.ctx) return; const t = this.at(); this.noise(t, 0.6, 0.5, 400, 0.7, 'lowpass', 0.005); this.tone(70, t, 0.5, 0.4, 'sine', this.sfx, 0.4); }
  flare() { if (!this.ctx) return; const t = this.at(); this.noise(t, 1.6, 0.25, 3000, 0.5, 'highpass', 0.02); this.tone(300, t, 0.4, 0.1, 'sawtooth', this.sfx, 3); }
  hurt() { if (!this.ctx) return; const t = this.at(); this.tone(140, t, 0.25, 0.25, 'square', this.sfx, 0.6); this.noise(t, 0.15, 0.2, 900, 1); }
  burn(on) {
    if (!this.ctx) return;
    if (on && !this.burnNode) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.6; const g = this.ctx.createGain(); g.gain.value = 0.08; s.connect(f).connect(g).connect(this.sfx); s.start(); this.burnNode = s; }
    if (!on && this.burnNode) { this.burnNode.stop(); this.burnNode = null; }
  }
  glitch() { if (!this.ctx) return; const t = this.at(); for (let i = 0; i < 14; i++) this.tone(100 + Math.random() * 2000, t + i * 0.04, 0.05, 0.12, 'square'); }
  silence(sec) { if (!this.ctx) return; const t = this.ctx.currentTime; for (const g of [this.music, this.drone]) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0, t); } if (sec < 60) setTimeout(() => this.setMode(this.mode), sec * 1000); }
  // people talking: a little run of soft blips, each voice its own pitch
  babble(seed, n, d = 5, kind = '') {
    if (!this.ctx || d > 16) return;
    const t = this.at(), base = 220 + (seed % 97) * 3.2, vol = 0.035 * Math.max(0.15, 1 - d / 16) * (kind === 'whisper' ? 0.5 : kind === 'shout' ? 1.8 : 1);
    const k = Math.min(9, 2 + Math.floor(n / 9));
    for (let i = 0; i < k; i++) this.tone(base * (1 + 0.18 * Math.sin(seed + i * 2.1)) * (kind === 'pale' ? 0.7 : 1), t + i * 0.075, 0.06, vol, kind === 'whisper' ? 'sine' : 'triangle', this.sfx, 0.9 + (i % 3) * 0.08);
  }
  door(d = 5) { if (!this.ctx || d > 18) return; const t = this.at(), v = Math.max(0.1, 1 - d / 18); this.tone(320, t, 0.35, 0.03 * v, 'sawtooth', this.sfx, 1.4); this.noise(t + 0.3, 0.12, 0.12 * v, 500, 1.5, 'bandpass', 0.005); }
  chime() { if (!this.ctx) return; const t = this.at(); this.tone(1046, t, 0.6, 0.05, 'sine'); this.tone(784, t + 0.22, 0.8, 0.05, 'sine'); }
  pour() { if (!this.ctx) return; const t = this.at(); this.noise(t, 0.5, 0.12, 700, 2, 'bandpass', 0.05); this.tone(300, t, 0.4, 0.04, 'sine', this.sfx, 2.2); }
  coin(k = 0) { if (!this.ctx) return; const t = this.at(), f = 1568 * 2 ** ((k % 5) / 12); this.tone(f, t, 0.08, 0.025, 'sine'); this.tone(f * 1.5, t + 0.04, 0.1, 0.018, 'sine'); }
  gold() { if (!this.ctx) return; const t = this.at(); [1046, 1318, 1568, 2093].forEach((f, i) => this.tone(f, t + i * 0.07, 0.5, 0.045, 'sine')); this.noise(t, 0.6, 0.03, 6000, 0.8, 'highpass', 0.05); }
  fanfare() { if (!this.ctx) return; const t = this.at(), a = this.act >= 3; (a ? [262, 247, 233, 220] : [523, 659, 784, 1046]).forEach((f, i) => { this.tone(f, t + i * 0.09, 0.4, 0.06, a ? 'square' : 'triangle'); this.tone(f * 2, t + i * 0.09, 0.25, 0.015, 'sine'); }); }
  plant() { if (!this.ctx) return; const t = this.at(); this.noise(t, 0.18, 0.12, 600, 1.2, 'bandpass', 0.01); this.tone(520, t + 0.08, 0.15, 0.04, 'sine', this.sfx, 1.5); }
  windup() { if (!this.ctx) return; const t = this.at(); for (let i = 0; i < 6; i++) this.noise(t + i * 0.07, 0.04, 0.08, 3500, 3, 'bandpass', 0.003); this.tone(700, t + 0.45, 0.25, 0.04, 'sine', this.sfx, 1.6); }
  whirr() { if (!this.ctx) return; const t = this.at(); this.tone(90, t, 0.7, 0.07, 'sawtooth', this.sfx, 2.5); }
  roar() { if (!this.ctx) return; const t = this.at(); this.tone(55, t, 2.5, 0.5, 'sawtooth', this.sfx, 0.5); this.noise(t, 2.5, 0.5, 300, 0.6, 'lowpass', 0.2); }
}
