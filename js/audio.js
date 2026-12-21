// Audio del juego: música alegre con secuenciador y efectos de caricatura, todo sintetizado con WebAudio,
// más las voces grabadas.
export class Sound {
  constructor() { this.ctx = null; this.sfx = true; this.music = true; this.voices = {}; this.timer = null; this.step = 0; this.nextT = 0; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = this.ctx;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -16; this.comp.ratio.value = 4; this.comp.connect(c.destination);
    this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(this.comp);
    this.fx = c.createGain(); this.fx.gain.value = 0.85; this.fx.connect(this.master);
    this.mBus = c.createGain(); this.mBus.gain.value = 0.34; this.mBus.connect(this.master);
    // eco suave para que suene más "de juego"
    const dl = c.createDelay(); dl.delayTime.value = 0.19; const fb = c.createGain(); fb.gain.value = 0.22; const wet = c.createGain(); wet.gain.value = 0.18;
    this.fx.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(this.master);
    // ruido blanco reutilizable
    const len = c.sampleRate; const nb = c.createBuffer(1, len, c.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = nb;
    for (const n of ['voz1', 'voz2', 'nonono', 'teta', 'no', 'corre']) fetch('assets/audio/' + n + '.mp3').then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).then(buf => this.voices[n] = buf).catch(() => {});
  }
  get on() { return this.ctx && this.sfx; }
  // ---------- piezas básicas ----------
  osc(type, f0, f1, dur, vol, t0 = 0, bus, opt = {}) {
    const c = this.ctx, t = c.currentTime + t0, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + (opt.slide || dur));
    if (opt.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = opt.vib; lg.gain.value = opt.vibAmt || 12; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + (opt.att || 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let out = g;
    if (opt.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opt.lp; f.Q.value = opt.q || 1; g.connect(f); out = f; }
    o.connect(g); out.connect(bus || this.fx); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, vol, type, f0, f1, t0 = 0, bus, q = 1) {
    const c = this.ctx, t = c.currentTime + t0, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus || this.fx); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  tone(freq, dur, type = 'sine', vol = 0.3, slide = 0, delay = 0) { if (this.on) this.osc(type, freq, slide ? freq + slide : 0, dur, vol, delay); }
  // ---------- efectos ----------
  jump(superJ) {
    if (!this.on) return;
    if (superJ) { this.osc('sine', 260, 1100, 0.5, 0.32, 0, null, { vib: 14, vibAmt: 30 }); this.osc('triangle', 520, 2200, 0.45, 0.1); for (let i = 0; i < 5; i++) this.osc('sine', 1600 + i * 300, 0, 0.12, 0.06, 0.05 + i * 0.05); }
    else { this.osc('sine', 230, 620, 0.26, 0.32, 0, null, { vib: 18, vibAmt: 20, slide: 0.18 }); this.osc('square', 460, 1240, 0.12, 0.04, 0, null, { lp: 2200 }); }
  }
  land() { if (!this.on) return; this.osc('sine', 150, 55, 0.14, 0.35); this.noise(0.06, 0.08, 'lowpass', 900, 300); }
  lane(dir) { // "zaaap"
    if (!this.on) return;
    this.osc('sawtooth', dir > 0 ? 520 : 1900, dir > 0 ? 1900 : 420, 0.17, 0.09, 0, null, { lp: 3200, q: 8, slide: 0.14 });
    this.osc('square', dir > 0 ? 1040 : 3800, dir > 0 ? 3800 : 840, 0.12, 0.03, 0, null, { lp: 5000 });
    this.noise(0.15, 0.1, 'bandpass', dir > 0 ? 1200 : 4000, dir > 0 ? 4000 : 1200, 0, null, 3);
  }
  crawl() { // "shhht"
    if (!this.on) return;
    this.noise(0.42, 0.26, 'highpass', 2600, 3600, 0, null, 0.8);
    this.noise(0.4, 0.12, 'bandpass', 5200, 3000, 0, null, 2);
    this.noise(0.03, 0.22, 'highpass', 5000, 0, 0.4);   // la "t" final
  }
  banana() {
    if (!this.on) return;
    // "ting": campanita limpia, directa (sin eco)
    const f = 2093;
    this.osc('sine', f, 0, 0.32, 0.2, 0, this.master, { att: 0.002 });
    this.osc('sine', f * 2.76, 0, 0.12, 0.045, 0, this.master, { att: 0.002 });
    this.osc('sine', f * 0.5, 0, 0.08, 0.05, 0, this.master, { att: 0.002 });
  }
  hit() {
    if (!this.on) return;
    this.osc('triangle', 420, 110, 0.32, 0.4, 0, null, { slide: 0.25 }); this.noise(0.18, 0.25, 'lowpass', 1800, 200);
    for (let i = 0; i < 3; i++) this.osc('sine', 1400 - i * 200, 0, 0.08, 0.05, 0.12 + i * 0.07); // "estrellitas"
  }
  powerArdilla() {
    if (!this.on) return;
    for (let i = 0; i < 4; i++) this.osc('sine', 1500 + i * 120, 2300 + i * 160, 0.07, 0.12, i * 0.075, null, { slide: 0.05 }); // chillidos
    [659, 784, 988, 1319].forEach((f, i) => this.osc('triangle', f, 0, 0.18, 0.14, 0.32 + i * 0.07));
  }
  powerTenis() {
    if (!this.on) return;
    this.osc('sawtooth', 180, 1400, 0.55, 0.12, 0, null, { lp: 2600, q: 6, slide: 0.5 });
    [523, 659, 784, 988, 1175].forEach((f, i) => { this.osc('square', f, 0, 0.12, 0.05, 0.12 + i * 0.06, null, { lp: 3500 }); this.osc('sine', f * 2, 0, 0.16, 0.06, 0.12 + i * 0.06); });
  }
  power() { this.powerArdilla(); }
  footstep(vol = 1) { if (!this.on) return; this.osc('sine', 210, 95, 0.05, 0.05 * vol, 0, null, { att: 0.002 }); this.noise(0.035, 0.03 * vol, 'lowpass', 1600, 700); }
  papaStep(vol = 1) { if (!this.on || vol <= 0.02) return; this.osc('sine', 120, 52, 0.1, 0.14 * vol, 0, null, { att: 0.003 }); this.noise(0.07, 0.06 * vol, 'lowpass', 700, 250); }
  toyCar() { if (!this.on) return; this.osc('sawtooth', 150, 210, 0.7, 0.05, 0, null, { vib: 28, vibAmt: 30, lp: 900 }); this.osc('square', 300, 420, 0.7, 0.02, 0, null, { vib: 28, vibAmt: 40, lp: 1400 }); this.tone(1568, 0.09, 'triangle', 0.08, 0, 0.05); this.tone(1318, 0.12, 'triangle', 0.08, 0, 0.17); }
  good() { if (!this.on) return; [784, 988, 1319].forEach((f, i) => this.osc('triangle', f, 0, 0.18, 0.12, i * 0.07)); }
  powerX2() { if (!this.on) return; [523, 659, 784, 1047, 1319].forEach((f, i) => { this.osc('triangle', f, 0, 0.2, 0.14, i * 0.055); this.osc('sine', f * 2, 0, 0.18, 0.05, i * 0.055 + 0.02); }); this.osc('sine', 2093, 0, 0.5, 0.12, 0.3, this.master, { att: 0.002 }); }
  life() { if (!this.on) return; [784, 988, 1175, 1568].forEach((f, i) => { this.osc('triangle', f, 0, 0.3, 0.16, i * 0.08); this.osc('sine', f * 2, 0, 0.25, 0.05, i * 0.08 + 0.02); }); }
  throwIt() { if (!this.on) return; this.noise(0.28, 0.18, 'bandpass', 700, 2600, 0, null, 2); }
  bonk() { if (!this.on) return; this.osc('triangle', 520, 160, 0.22, 0.32, 0, null, { slide: 0.18 }); this.noise(0.08, 0.15, 'lowpass', 2000, 400); this.osc('sine', 1200, 0, 0.1, 0.06, 0.15); this.osc('sine', 1500, 0, 0.1, 0.05, 0.25); }
  powerEnd() { if (this.on) [880, 660, 523].forEach((f, i) => this.osc('triangle', f, 0, 0.12, 0.08, i * 0.08)); }
  count(n) { if (!this.on) return; if (n > 0) this.osc('square', 660, 0, 0.13, 0.08, 0, null, { lp: 2500 }); else { this.osc('square', 1320, 0, 0.35, 0.09, 0, null, { lp: 3500 }); this.osc('triangle', 660, 0, 0.35, 0.16); } }
  win() { if (!this.on) return; [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => { this.osc('square', f, 0, 0.22, 0.06, i * 0.11, null, { lp: 3000 }); this.osc('triangle', f, 0, 0.3, 0.14, i * 0.11); }); }
  lose() {
    if (!this.on) return;
    if (this.voices.nonono) this.voice('nonono');
    [392, 370, 349, 294].forEach((f, i) => this.osc('sawtooth', f, i === 3 ? f * 0.92 : 0, i === 3 ? 0.9 : 0.32, 0.05, 1.3 + i * 0.3, null, { lp: 900, vib: i === 3 ? 6 : 0, vibAmt: 8 }));
  }
  voice(n) {
    if (!this.on || !this.voices[n]) return;
    const s = this.ctx.createBufferSource(); s.buffer = this.voices[n]; const g = this.ctx.createGain(); g.gain.value = 1.0; s.connect(g); g.connect(this.master); s.start();
  }
  // ---------- música: canción infantil alegre y brincadita (marimba, xilófono, ukulele, palmas) ----------
  marimba(f, t, vol, b) { this.osc('sine', f, 0, 0.32, vol, t, b, { att: 0.003 }); this.osc('sine', f * 4, 0, 0.07, vol * 0.22, t, b, { att: 0.002 }); this.osc('triangle', f * 2, 0, 0.12, vol * 0.18, t, b, { att: 0.002 }); }
  uke(notes, t, vol, b) { notes.forEach((n, i) => { const f = 440 * Math.pow(2, (n - 69) / 12); this.osc('triangle', f, 0, 0.26, vol, t + i * 0.012, b, { att: 0.003 }); this.osc('sawtooth', f, 0, 0.12, vol * 0.25, t + i * 0.012, b, { lp: 2200, att: 0.003 }); }); }
  startMusic() {
    if (!this.ctx || this.timer) return;
    const BPM = 132, st = 60 / BPM / 4; this.nextT = this.ctx.currentTime + 0.08; this.step = 0;
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);
    const mel = [
      [72, 0, 72, 76, 79, 0, 76, 0, 81, 0, 79, 0, 76, 0, 72, 0], [74, 0, 74, 77, 79, 0, 77, 0, 74, 0, 71, 0, 67, 0, 0, 0],
      [72, 0, 72, 76, 81, 0, 79, 0, 76, 0, 81, 0, 84, 0, 0, 0], [81, 0, 79, 77, 76, 0, 74, 0, 72, 0, 74, 76, 77, 0, 79, 0],
      [84, 0, 0, 84, 83, 0, 81, 0, 79, 0, 76, 0, 79, 0, 81, 0], [81, 0, 0, 81, 79, 0, 77, 0, 76, 0, 77, 0, 79, 0, 0, 0],
      [79, 77, 76, 74, 76, 0, 74, 72, 74, 0, 79, 0, 77, 0, 74, 0], [72, 0, 76, 0, 79, 0, 84, 0, 72, 0, 0, 0, 0, 0, 0, 0]].flat();
    const chords = [[60, 64, 67, 72], [55, 59, 62, 67], [57, 60, 64, 69], [53, 57, 60, 65], [60, 64, 67, 72], [53, 57, 60, 65], [55, 59, 62, 67], [60, 64, 67, 72]];
    const bass = [48, 43, 45, 41, 48, 41, 43, 48];
    const strum = { 0: 1, 3: 0.6, 6: 0.8, 8: 1, 10: 0.6, 12: 0.8, 14: 0.6 };
    const tick = () => {
      if (!this.ctx) return;
      while (this.nextT < this.ctx.currentTime + 0.12) {
        const i = this.step % 128, bar = Math.floor(i / 16), s = i % 16, t = this.nextT - this.ctx.currentTime, b = this.mBus;
        if (this.music && this.ctx.state === 'running') {
          if (s % 4 === 0) this.osc('sine', 130, 48, 0.16, 0.75, t, b, { slide: 0.1 });                          // bombo suave
          if (s === 4 || s === 12) { this.noise(0.09, 0.32, 'bandpass', 1500, 1100, t, b, 1); this.noise(0.04, 0.22, 'highpass', 3500, 0, t + 0.012, b); } // palmas
          this.noise(0.025, s % 2 ? 0.07 : 0.11, 'highpass', 7500, 0, t, b);                                    // maraca
          if (s === 0 || s === 6 || s === 8 || s === 14) this.osc('triangle', hz(bass[bar] + (s === 6 || s === 14 ? 7 : 0)), 0, st * 1.6, 0.55, t, b); // bajo brincado
          if (strum[s]) this.uke(chords[bar], t, 0.05 * strum[s], b);                                           // ukulele
          const m = mel[i]; if (m) { this.marimba(hz(m), t, 0.2, b); if (bar >= 4) this.osc('triangle', hz(m + 12), 0, 0.1, 0.05, t, b); } // marimba + xilófono
          if (i === 124) this.osc('sine', 600, 1500, 0.32, 0.09, t, b, { slide: 0.3 });                           // silbato al final de la vuelta
        }
        this.nextT += st; this.step++;
      }
    };
    this.timer = setInterval(tick, 30); tick();
  }
  stopMusic() { clearInterval(this.timer); this.timer = null; }
}
