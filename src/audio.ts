/** Tiny procedural sound engine: no audio files, everything is synthesized with WebAudio. */
class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambience: { stop: () => void } | null = null;
  enabled = true;

  /** Must be called from a user gesture (browsers block audio before that). */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.6 : 0;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(on ? 0.6 : 0, this.ctx.currentTime, 0.05);
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.2, slideTo?: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol = 0.2, filterFreq = 1200, delay = 0, type: BiquadFilterType = 'lowpass'): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime + delay;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
  }

  bell(): void {
    this.tone(1318, 0.5, 'sine', 0.18);
    this.tone(1975, 0.35, 'sine', 0.08, undefined, 0.01);
  }
  click(): void {
    this.tone(900, 0.04, 'square', 0.06);
  }
  paper(): void {
    this.noise(0.12, 0.12, 3000, 0, 'highpass');
  }
  pick(): void {
    this.tone(520, 0.06, 'triangle', 0.15, 700);
  }
  cash(combo: number): void {
    const base = 660 * Math.pow(1.06, Math.min(combo, 12));
    this.tone(base, 0.08, 'square', 0.12);
    this.tone(base * 1.5, 0.16, 'square', 0.12, undefined, 0.07);
    this.noise(0.08, 0.06, 6000, 0.05, 'highpass');
  }
  golden(): void {
    [0, 0.07, 0.14, 0.21].forEach((d, i) => this.tone(880 * Math.pow(1.26, i), 0.18, 'triangle', 0.14, undefined, d));
  }
  ok(): void {
    this.tone(523, 0.08, 'triangle', 0.14);
    this.tone(784, 0.12, 'triangle', 0.14, undefined, 0.06);
  }
  error(): void {
    this.tone(180, 0.28, 'sawtooth', 0.18, 90);
    this.tone(120, 0.28, 'square', 0.1, 70);
  }
  shutter(): void {
    this.noise(0.45, 0.35, 700);
    for (let i = 0; i < 6; i++) this.tone(90 + i * 4, 0.05, 'square', 0.08, undefined, i * 0.06);
    this.tone(60, 0.25, 'sine', 0.3, 40, 0.38);
  }
  scare(): void {
    this.noise(1.2, 0.6, 2500);
    this.tone(70, 1.2, 'sawtooth', 0.35, 40);
    this.tone(1100, 0.9, 'sawtooth', 0.12, 1600);
    this.tone(1170, 0.9, 'sawtooth', 0.12, 1500);
  }
  tick(): void {
    this.tone(2000, 0.03, 'square', 0.04);
  }
  dawn(): void {
    [0, 0.12, 0.24, 0.36].forEach((d, i) => this.tone([523, 659, 784, 1046][i], 0.4, 'triangle', 0.12, undefined, d));
  }
  gameOver(): void {
    [0, 0.25, 0.5].forEach((d, i) => this.tone([392, 330, 262][i], 0.5, 'triangle', 0.15, undefined, d));
    this.tone(65, 1.6, 'sine', 0.25, 45, 0.6);
  }

  /** Rain + fluorescent hum loop. */
  startAmbience(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.ambience) return;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const rain = ctx.createBufferSource();
    rain.buffer = buf;
    rain.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.value = 1400;
    lp.Q.value = 0.4;
    const rg = ctx.createGain();
    rg.gain.value = 0.05;
    rain.connect(lp).connect(rg).connect(this.master);
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.value = 50;
    const hf = ctx.createBiquadFilter();
    hf.type = 'lowpass';
    hf.frequency.value = 160;
    const hg = ctx.createGain();
    hg.gain.value = 0.025;
    hum.connect(hf).connect(hg).connect(this.master);
    rain.start();
    hum.start();
    this.ambience = {
      stop: () => {
        rain.stop();
        hum.stop();
      },
    };
  }
  stopAmbience(): void {
    this.ambience?.stop();
    this.ambience = null;
  }
}

export const sfx = new Sfx();
