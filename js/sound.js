// Small generative soundscape (Web Audio). Muted by default; nothing is
// created until the visitor turns sound on.
export class Sound {
  constructor() { this.ctx = null; this.on = false; }

  init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(ctx.destination);

    // warm pad
    const padFilter = ctx.createBiquadFilter(); padFilter.type = 'lowpass'; padFilter.frequency.value = 900;
    const padGain = ctx.createGain(); padGain.gain.value = 0.05;
    padFilter.connect(padGain).connect(this.master);
    [220, 277.18, 329.63, 440].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = (i - 1.5) * 4;
      const g = ctx.createGain(); g.gain.value = i === 3 ? 0.25 : 0.5;
      o.connect(g).connect(padFilter); o.start();
    });
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 350; lfo.connect(lfoGain).connect(padFilter.frequency); lfo.start();

    // wind
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.6;
    const wind = ctx.createGain(); wind.gain.value = 0.018;
    noise.connect(bp).connect(wind).connect(this.master); noise.start();

    // hoverboard hum
    this.hum = ctx.createOscillator(); this.hum.type = 'sawtooth'; this.hum.frequency.value = 60;
    const humF = ctx.createBiquadFilter(); humF.type = 'lowpass'; humF.frequency.value = 280;
    this.humGain = ctx.createGain(); this.humGain.gain.value = 0;
    this.hum.connect(humF).connect(this.humGain).connect(this.master); this.hum.start();
    return true;
  }

  async toggle() {
    if (!this.ctx && !this.init()) return false;
    this.on = !this.on;
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    this.master.gain.setTargetAtTime(this.on ? 0.6 : 0, this.ctx.currentTime, 0.25);
    if (this.on) this.chime();
    return this.on;
  }

  setSpeed(s) {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    this.hum.frequency.setTargetAtTime(55 + s * 3, t, 0.2);
    this.humGain.gain.setTargetAtTime(0.012 + Math.min(s / 27, 1) * 0.035, t, 0.2);
  }

  tone(freqs, dur = 1.2, vol = 0.06, type = 'sine') {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    freqs.forEach((f, i) => {
      const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f;
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t + i * 0.06);
      g.gain.linearRampToValueAtTime(vol, t + i * 0.06 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.06 + dur);
      o.connect(g).connect(this.master); o.start(t + i * 0.06); o.stop(t + i * 0.06 + dur + 0.05);
    });
  }
  chime() { this.tone([880, 1318.5, 1760], 1.3, 0.04); }
  jump() { this.tone([392, 587], 0.35, 0.04, 'triangle'); }
  whoosh() { this.tone([330, 440, 660], 0.9, 0.03, 'triangle'); }
}
