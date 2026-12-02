// Процедурный звук на WebAudio — без файлов
export class SoundFX {
  constructor() { this.ctx = null; this.enabled = true; this.master = null; }
  init() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.4;
      this.master.connect(this.ctx.destination);
    } catch (e) { /* noop */ }
  }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  tone(freq, dur, type = 'square', vol = 0.5, slide = 0) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur);
  }
  noise(dur = 0.15, vol = 0.4, freq = 1000) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t);
  }
  punch() { this.noise(0.08, 0.5, 900); this.tone(140, 0.1, 'sine', 0.5, -60); }
  kick() { this.noise(0.12, 0.6, 700); this.tone(100, 0.14, 'sine', 0.6, -50); }
  whoosh() { this.noise(0.12, 0.25, 2500); }
  block() { this.tone(1200, 0.08, 'square', 0.3, -400); this.noise(0.06, 0.3, 4000); }
  blood() { this.noise(0.2, 0.5, 500); this.tone(90, 0.2, 'sawtooth', 0.4, -40); }
  fireball() { this.tone(300, 0.3, 'sawtooth', 0.3, 500); this.noise(0.25, 0.3, 1500); }
  explosion() { this.noise(0.5, 0.8, 300); this.tone(55, 0.5, 'sine', 0.8, -25); }
  dash() { this.noise(0.15, 0.3, 3000); this.tone(500, 0.15, 'sine', 0.2, 300); }
  jump() { this.tone(300, 0.12, 'sine', 0.2, 200); }
  fatality() { this.tone(65, 0.6, 'sawtooth', 0.7, -30); this.noise(0.5, 0.7, 400); setTimeout(() => this.tone(45, 0.7, 'square', 0.6, -20), 150); }
  ko() { this.tone(80, 0.8, 'sawtooth', 0.7, -50); this.noise(0.6, 0.6, 350); }
  bell() { this.tone(880, 0.5, 'sine', 0.4); setTimeout(() => this.tone(880, 0.5, 'sine', 0.3), 300); }
  ui() { this.tone(440, 0.07, 'sine', 0.2, 110); }
  round() { this.tone(220, 0.2, 'square', 0.4); setTimeout(() => this.tone(330, 0.3, 'square', 0.4), 180); }
}
