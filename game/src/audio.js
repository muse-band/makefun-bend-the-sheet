// Parametric WebAudio SFX: granite slide rumble, stone clack, brush swish,
// crowd swell and UI ticks. No audio assets, everything synthesized.

export class RinkAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.slideGain = null;
    this.sweepGain = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = noise;
    this.slideGain = this.loopNoise(320, 'lowpass');
    this.sweepGain = this.loopNoise(2600, 'bandpass');
  }

  loopNoise(freq, type) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type; filter.frequency.value = freq;
    const gain = this.ctx.createGain(); gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start();
    return gain;
  }

  setSlide(speed01) {
    if (!this.ctx || this.muted) return;
    this.slideGain.gain.setTargetAtTime(speed01 * 0.10, this.ctx.currentTime, 0.08);
  }

  setSweep(vigor) {
    if (!this.ctx || this.muted) return;
    this.sweepGain.gain.setTargetAtTime(vigor * 0.07, this.ctx.currentTime, 0.05);
  }

  clack(strength) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1900 + strength * 500, t);
    osc.frequency.exponentialRampToValueAtTime(700, t + 0.07);
    gain.gain.setValueAtTime(Math.min(0.5, 0.12 + strength * 0.22), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + 0.16);
  }

  cheer(big) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 900; filter.Q.value = 0.6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(big ? 0.22 : 0.10, t + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (big ? 2.2 : 1.2));
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(t); src.stop(t + 2.4);
  }

  tick() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle'; osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.06, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + 0.09);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) {
      this.slideGain.gain.value = 0;
      this.sweepGain.gain.value = 0;
    }
    return this.muted;
  }
}
