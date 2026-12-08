// Everything audible, synthesised: a cheerful little tune, the hum of the chairs,
// the wind outside, and the noises things make.
const TUNE = [72, 76, 79, 76, 77, 74, 72, 0, 74, 77, 81, 79, 76, 72, 74, 0, 72, 76, 79, 84, 81, 79, 77, 0, 76, 74, 72, 74, 76, 72, 72, 0];

// ---- the music: a new little song each time, then a quiet spell, so it never loops the same way twice
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
// chord roots, as steps of the scale, one per bar
const PROGS = [[0, 5, 3, 4], [0, 3, 1, 4], [5, 3, 0, 4], [0, 4, 5, 3], [3, 4, 2, 5], [0, 2, 3, 4], [0, 5, 1, 4], [3, 0, 4, 0], [0, 3, 0, 4], [5, 4, 3, 4], [1, 4, 0, 5], [0, 1, 3, 4]];
// rhythms for a bar of eight quavers: 1 = a note starts here
const RHY = [[1, 0, 1, 0, 1, 0, 1, 0], [1, 0, 0, 0, 1, 0, 1, 1], [1, 1, 1, 0, 1, 0, 0, 0], [1, 0, 1, 1, 1, 0, 0, 0], [1, 0, 0, 1, 0, 0, 1, 0], [1, 0, 0, 0, 1, 0, 0, 0], [0, 0, 1, 0, 1, 0, 1, 0], [1, 1, 0, 1, 1, 0, 1, 0], [1, 0, 0, 0, 0, 0, 1, 0], [1, 0, 1, 0, 0, 0, 0, 0]];
const FORMS = [['A', 'A', 'B', 'A'], ['A', 'B', 'A', 'B', 'C', 'A'], ['A', 'A', 'B', 'B', 'A'], ['A', 'B', 'C', 'A'], ['I', 'A', 'B', 'A', 'B'], ['A', 'B', 'B', 'A', 'C', 'C', 'A']];
const LEADS = ['bell', 'flute', 'marimba', 'glock', 'whistle'];
const pick = (r, a) => a[Math.floor(r() * a.length)];
function makeSong(r, act, night, first) {
  const minor = act >= 2 ? r() < 0.6 : r() < 0.15;
  const scale = minor ? MINOR : MAJOR, key = pick(r, [60, 62, 65, 67, 58, 63, 64]);
  const bpm = (act >= 2 ? 72 + r() * 26 : 90 + r() * 36) * (night ? 0.85 : 1);
  const progs = { A: pick(r, PROGS), B: pick(r, PROGS), C: pick(r, PROGS), I: [0, 0, 4, 4] };
  // a phrase: four bars of notes over a progression. Notes are scale steps, kept near the last one, landing on the chord on strong beats
  const phrase = (prog, seed) => {
    const bars = []; let last = seed ?? (2 + Math.floor(r() * 4));
    const motif = [pick(r, RHY), pick(r, RHY)];
    for (let b = 0; b < 4; b++) {
      const rh = b === 3 ? pick(r, [[1, 0, 0, 0, 0, 0, 0, 0], [1, 0, 1, 0, 1, 0, 0, 0], [1, 0, 0, 0, 1, 0, 0, 0]]) : motif[b % 2], root = prog[b], notes = [];
      for (let e = 0; e < 8; e++) {
        if (!rh[e]) { notes.push(null); continue; }
        if (e % 4 === 0) { const ct = [root, root + 2, root + 4, root + 7].map((d) => d + 7 * Math.round((last - d) / 7)); last = ct.reduce((a, d) => (Math.abs(d - last) < Math.abs(a - last) ? d : a)); }
        else last += pick(r, [-2, -1, -1, 1, 1, 2, 0]);
        last = Math.max(-2, Math.min(10, last));
        let len = 1; while (e + len < 8 && !rh[e + len]) len++;
        notes.push({ d: last, len });
      }
      bars.push(notes);
    }
    return bars;
  };
  const mel = { A: phrase(progs.A), B: phrase(progs.B), C: r() < 0.5 ? null : phrase(progs.C), I: null };
  // the second time round, a phrase changes a note or two
  const vary = (bars) => bars.map((bar, b) => bar.map((n) => (n && b < 3 && r() < 0.18 ? { ...n, d: Math.max(-2, Math.min(10, n.d + pick(r, [-2, -1, 1, 2]))) } : n)));
  const form = first ? ['A', 'A', 'B', 'A'] : pick(r, FORMS), seen = {};
  const sections = form.map((s) => { const m = mel[s] && seen[s] ? vary(mel[s]) : mel[s]; seen[s] = 1; return { prog: progs[s], mel: m, s }; });
  const song = {
    scale, key, minor, eighth: 30 / bpm, sections, lead: first ? 'bell' : pick(r, LEADS), oct: 0,
    bass: pick(r, ['root', 'walk', 'pulse']), comp: pick(r, ['arp', 'pad', 'off', 'none']), drums: r() < 0.55 ? pick(r, ['shaker', 'tick', 'soft']) : null,
    vol: 0.85 + r() * 0.3,
  };
  if (['bell', 'flute', 'marimba'].includes(song.lead) && r() < 0.3) song.oct = 12;
  return song;
}

export class Audio {
  constructor() { this.ctx = null; this.vol = 0.9; this.musicVol = 1; this.act = 1; this.next = 0; this.step = 0; this.mode = 'hub'; this.song = null; this.songs = 0; this.boxTune = TUNE; }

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
    this.music = c.createGain(); this.music.gain.value = 0.5 * this.musicVol; this.music.connect(this.master); this.music.connect(this.verb);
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
  setMusicVolume(v) { this.musicVol = v; this.setMode(this.mode); }
  setMode(m) {
    this.mode = m; if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.drone.gain.setTargetAtTime(m === 'floor' ? (this.act >= 3 ? 0.26 : 0.5) : 0, t, 1.2);
    this.music.gain.setTargetAtTime((m === 'floor' ? (this.act >= 3 ? 0.45 : 0.12) : 0.5) * this.musicVol, t, 1.2);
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

  // the clinic's music: song after song, each one new, with a rest between. It goes wrong later.
  tick(night = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.next < now - 1) this.next = now;
    if (this.act >= 3) { this.grim(now, night); return; }
    if (this.pad) this.pad.gain.setTargetAtTime(0, now, 1.5);
    while (this.next < now + 0.3) {
      if (!this.song) {
        this.song = makeSong(Math.random, this.act, night, this.songs === 0); this.songs++; this.pos = 0;
        this.last = this.song.sections.map((x) => x.s).join('');
      }
      const S = this.song, per = 32, sec = S.sections[Math.floor(this.pos / per)];
      if (!sec) {
        // a quiet spell before the next one (longer at night)
        this.song = null; this.next += (night ? 14 : 7) + Math.random() * (night ? 20 : 14); continue;
      }
      this.play(S, sec, this.pos % per, this.next, night);
      this.next += S.eighth; this.pos++;
    }
  }
  play(S, sec, e, t, night) {
    const bar = Math.floor(e / 8), q = e % 8, v = 0.05 * S.vol * (night ? 0.6 : 1) * (this.act === 2 ? 0.85 : 1);
    const sour = () => (this.act === 2 && Math.random() < 0.12 ? -0.3 - Math.random() * 0.3 : 0);
    const deg = (d) => { const o = Math.floor(d / 7), i = ((d % 7) + 7) % 7; return S.key + S.scale[i] + 12 * o; };
    const hz = (m) => 440 * 2 ** ((m - 69 + sour()) / 12);
    const root = sec.prog[bar], chord = [root, root + 2, root + 4];
    // the tune
    const n = sec.mel?.[bar]?.[q];
    if (n) this.voice(S.lead, hz(deg(n.d) + 12 + S.oct), t, n.len * S.eighth, v);
    // the bass
    const bm = deg(root) - 24;
    if (S.bass === 'root' && (q === 0 || q === 4)) this.tone(hz(bm + (q === 4 && Math.random() < 0.4 ? 7 : 0)), t, S.eighth * 3.5, v * 0.75, 'triangle', this.music);
    else if (S.bass === 'walk' && q % 2 === 0) this.tone(hz(deg(root + [0, 2, 4, 2][q / 2]) - 24), t, S.eighth * 1.8, v * 0.65, 'triangle', this.music);
    else if (S.bass === 'pulse' && (q === 0 || q === 3 || q === 6)) this.tone(hz(bm), t, S.eighth * 1.5, v * 0.7, 'triangle', this.music);
    // the chords (left out of an intro's first bars and of a quiet C)
    if (sec.s !== 'I' || bar >= 2) {
      if (S.comp === 'arp') { const d = chord[[0, 1, 2, 1][q % 4]]; if (q % 2 === 1 || !n) this.tone(hz(deg(d)), t, S.eighth * 1.6, v * 0.28, 'sine', this.music); }
      else if (S.comp === 'pad' && q === 0) for (const d of chord) this.tone(hz(deg(d)), t, S.eighth * 7.5, v * 0.18, 'sine', this.music);
      else if (S.comp === 'off' && (q === 2 || q === 6)) for (const d of chord) this.tone(hz(deg(d)), t, S.eighth * 0.9, v * 0.16, 'triangle', this.music);
    }
    // something to tap along to
    if (S.drums && sec.s !== 'I' && !(sec.s === 'C' && bar < 2)) {
      if (S.drums === 'shaker') this.hush(t, 0.05, (q % 2 ? 0.012 : 0.02) * S.vol * (night ? 0.5 : 1), 6000);
      else if (S.drums === 'tick' && q % 2 === 0) this.hush(t, 0.03, (q % 4 ? 0.012 : 0.02) * (night ? 0.5 : 1), 3200);
      else if (S.drums === 'soft' && (q === 0 || q === 4)) this.tone(q === 0 ? 70 : 90, t, 0.18, v * 1.1, 'sine', this.music, 0.5);
    }
  }
  // the instruments the tune can be played on
  voice(kind, f, t, len, v) {
    const m = this.music;
    if (kind === 'bell') { this.tone(f, t, 1.1, v, 'sine', m); this.tone(f * 2, t, 0.5, v * 0.25, 'sine', m); }
    else if (kind === 'flute') { this.tone(f, t, Math.max(0.25, len * 1.05), v * 0.9, 'triangle', m); }
    else if (kind === 'marimba') { this.tone(f, t, 0.45, v * 1.1, 'sine', m); this.tone(f * 4, t, 0.08, v * 0.3, 'sine', m); }
    else if (kind === 'glock') { this.tone(f * 2, t, 0.9, v * 0.55, 'sine', m); this.tone(f * 5.4, t, 0.2, v * 0.1, 'sine', m); }
    else { this.tone(f * 2, t, Math.max(0.2, len * 0.9), v * 0.4, 'sine', m, 1.004); }
  }
  // a soft tick of noise, for the drums
  hush(t, dur, vol, freq) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.music); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  // the last act: a low, sour hum that breathes; the jingle on a music box that's running down; and now and then
  // something else (a heartbeat, strings scraping high up, whispering, a groan of metal, something rushing closer)
  grim(now, night) {
    const c = this.ctx, v = night ? 0.8 : 1;
    if (!this.pad) {
      const g = this.pad = c.createGain(); g.gain.value = 0; g.connect(this.music);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 340; lp.Q.value = 5; lp.connect(g);
      const lfo = c.createOscillator(); lfo.frequency.value = 0.06; const lg = c.createGain(); lg.gain.value = 210; lfo.connect(lg).connect(lp.frequency); lfo.start();
      // D, a fifth that isn't (G sharp), and E flat high above: nothing settles
      for (const [f, type, gv] of [[36.7, 'sawtooth', 0.09], [37.15, 'sawtooth', 0.08], [51.9, 'sawtooth', 0.06], [73.4, 'triangle', 0.07], [155.6, 'triangle', 0.035], [103.8, 'sine', 0.05]]) {
        const o = c.createOscillator(); o.type = type; o.frequency.value = f; const og = c.createGain(); og.gain.value = gv; o.connect(og).connect(lp); o.start();
      }
      // a thin high whine that wavers
      const hi = c.createOscillator(); hi.type = 'sine'; hi.frequency.value = 1244.5; const hv = c.createOscillator(); hv.frequency.value = 0.31; const hvg = c.createGain(); hvg.gain.value = 9; hv.connect(hvg).connect(hi.frequency); hv.start();
      const hg = c.createGain(); hg.gain.value = 0.0; hi.connect(hg).connect(g); hi.start(); this.whine = hg;
      const wl = c.createOscillator(); wl.frequency.value = 0.045; const wg = c.createGain(); wg.gain.value = 0.006; wl.connect(wg).connect(hg.gain); wl.start();
      this.evT = now + 4; this.boxRest = 0;
    }
    this.pad.gain.setTargetAtTime(0.75 * v, now, 2.5);
    // the music box: slow, dragging, sinking out of tune, notes missing; it slows to a stop, rests, starts again
    // (each time it starts again, it's a different tune it half remembers)
    const tune = this.boxTune;
    while (this.next < now + 0.4) {
      const i = this.step % tune.length;
      if (i === 0 && this.boxRest > 0) { this.next += this.boxRest; this.boxRest = 0; continue; }
      if (tune[i] && Math.random() > 0.2) {
        const sink = -0.25 - (i / tune.length) * 0.9 - Math.random() * 0.25, f = 440 * 2 ** ((tune[i] - 69 + sink) / 12);
        this.box(f, this.next, 0.05 * v);
        if (Math.random() < 0.18) this.box(f * 1.0595, this.next + 0.02, 0.02 * v); // a wrong note under it
      }
      if (i % 8 === 0) this.tone(440 * 2 ** (([38, 37, 38, 44][Math.floor(i / 8) % 4] - 69) / 12), this.next, 3.5, 0.07 * v, 'triangle', this.music, 0.97);
      const drag = 1 + (i / tune.length) * 1.1 + Math.sin(this.step * 0.37) * 0.12;
      this.next += 0.5 * drag; this.step++;
      if (this.step % tune.length === 0) {
        this.boxRest = 3 + Math.random() * 4;
        if (Math.random() < 0.7) { const S = makeSong(Math.random, 1, false, false), out = []; for (const sec of S.sections.slice(0, 2)) for (const bar of sec.mel || []) for (const n of bar) out.push(n ? 62 + S.scale[((n.d % 7) + 7) % 7] + 12 * Math.floor(n.d / 7) + 12 : 0); this.boxTune = out.length >= 16 ? out.slice(0, 32) : TUNE; } else this.boxTune = TUNE;
        this.step = 0;
      }
    }
    // something else, every so often
    if (now > this.evT) {
      const t = now + 0.1, r = Math.random();
      if (r < 0.24) { for (let k = 0; k < 3; k++) { this.tone(52, t + k * 1.05, 0.3, 0.55 * v, 'sine', this.music, 0.55); this.tone(46, t + k * 1.05 + 0.27, 0.32, 0.4 * v, 'sine', this.music, 0.55); } }
      else if (r < 0.42) { const f = 1400 + Math.random() * 900; this.swell([f, f * 1.059, f * 1.122], t, 4.5, 0.03 * v, 'sawtooth', 3200, 2, Math.random() < 0.5 ? 0.94 : 1.05); }
      else if (r < 0.58) { for (let k = 0; k < 9; k++) this.noise(t + k * 0.13 + Math.random() * 0.05, 0.07 + Math.random() * 0.12, 0.05 * v, 900 + Math.random() * 1900, 6, 'bandpass', 0.02); }
      else if (r < 0.72) { this.swell([72, 72 * 1.03], t, 3.2, 0.12 * v, 'sawtooth', 420, 9, 0.72); this.noise(t, 3.0, 0.06 * v, 260, 14, 'bandpass', 0.8); }
      else if (r < 0.86) { const s2 = c.createBufferSource(); s2.buffer = this.noiseBuf; s2.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2600, t + 2.6); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * v, t + 2.6); g.gain.setValueAtTime(0.0001, t + 2.62); s2.connect(f).connect(g).connect(this.music); s2.start(t); s2.stop(t + 2.7); }
      else { for (const f of [55, 58.3, 77.8, 82.4]) this.tone(f, t, 4, 0.16 * v, 'triangle', this.music, 0.92); this.noise(t, 0.4, 0.3 * v, 160, 0.8, 'lowpass', 0.004); }
      this.evT = now + 5 + Math.random() * 8;
    }
  }
  // a music box tine: a pure note with two out-of-tune ring tones, sagging flat as it dies
  box(f, t, v) { this.tone(f, t, 2.4, v, 'sine', this.music, 0.982); this.tone(f * 2.76, t, 0.7, v * 0.28, 'sine', this.music, 0.99); this.tone(f * 5.4, t, 0.25, v * 0.12, 'sine', this.music); }
  // several voices rising together and falling away (strings, a groan)
  swell(freqs, t, dur, vol, type = 'sawtooth', ff = 1800, q = 1, slide = 1) {
    const c = this.ctx, f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = ff; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g).connect(this.music);
    const vib = c.createOscillator(); vib.frequency.value = 5.5; const vg = c.createGain(); vg.gain.value = 14; vib.connect(vg); vib.start(t); vib.stop(t + dur + 0.05);
    for (const fr of freqs) { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(fr, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(fr * slide, t + dur); vg.connect(o.detune); o.connect(f); o.start(t); o.stop(t + dur + 0.05); }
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
