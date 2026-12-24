/** A looping chiptune: one chord per bar, eight eighth-note steps per bar. */
export interface Track {
  bpm: number;
  volume: number;
  chords: number[][]; // MIDI notes per bar (arpeggiated an octave up)
  bass: number[]; // MIDI root per bar
  melody: number[]; // one MIDI note (0 = rest) per eighth note
  arp: number[]; // index into the chord per step, -1 = rest
  arpLen: number;
  leadLen: number;
  bassEvery: number;
  hats: boolean;
}

const _ = 0;

/** Title screen: light, a little eerie, A minor. Original composition. */
export const MENU: Track = {
  bpm: 92,
  volume: 0.5,
  chords: [
    [57, 60, 64], [57, 60, 64], [53, 57, 60], [53, 57, 60],
    [52, 55, 60], [55, 59, 62], [52, 56, 59], [52, 56, 59],
  ],
  bass: [45, 45, 41, 41, 48, 43, 40, 40],
  melody: [
    76, _, 72, _, 69, _, 72, 74,   76, _, _, 74, 72, _, _, _,
    72, _, 69, _, 65, _, 69, 72,   74, _, 72, _, 69, _, _, _,
    67, _, 72, _, 76, _, 74, 72,   71, _, _, 67, 74, _, _, _,
    71, _, 68, _, 64, _, 68, 71,   76, _, _, 75, 76, _, _, _,
  ],
  arp: [0, 1, 2, 1, 0, 1, 2, 1],
  arpLen: 0.9,
  leadLen: 1.7,
  bassEvery: 2,
  hats: true,
};

/** During the shift: slow, calm, lonely, D minor. Sparse so it never competes with reading. Original composition. */
export const NIGHT: Track = {
  bpm: 72,
  volume: 0.32,
  chords: [
    [50, 53, 57], [50, 53, 57], [46, 50, 53], [46, 50, 53],
    [43, 46, 50], [45, 49, 52], [50, 53, 57], [45, 49, 52],
  ],
  bass: [38, 38, 34, 34, 43, 45, 38, 33],
  melody: [
    69, _, _, _, 65, _, 67, _,     69, _, _, _, _, _, _, _,
    70, _, _, _, 69, _, 65, _,     62, _, _, _, _, _, _, _,
    67, _, _, 65, 62, _, _, _,     64, _, _, _, 61, _, _, _,
    62, _, 65, _, 69, _, _, _,     _, _, 64, _, 61, _, _, _,
  ],
  arp: [0, -1, 2, -1, 1, -1, 2, -1],
  arpLen: 1.8,
  leadLen: 3,
  bassEvery: 4,
  hats: false,
};

/** Tiny procedural sound engine: no audio files, everything is synthesized with WebAudio. */
class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  /** Two separate lines into the master: music, and everything else (effects, rain). */
  private musicOut: GainNode | null = null;
  private sfxOut: GainNode | null = null;
  private ambience: { stop: () => void } | null = null;
  musicOn = true;
  soundsOn = true;

  /** Must be called from a user gesture (browsers block audio before that). */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.6;
      this.master.connect(this.ctx.destination);
      this.musicOut = this.ctx.createGain();
      this.musicOut.gain.value = this.musicOn ? 1 : 0;
      this.musicOut.connect(this.master);
      this.sfxOut = this.ctx.createGain();
      this.sfxOut.gain.value = this.soundsOn ? 1 : 0;
      this.sfxOut.connect(this.master);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (this.musicOut && this.ctx) this.musicOut.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.05);
  }

  setSounds(on: boolean): void {
    this.soundsOn = on;
    if (this.sfxOut && this.ctx) this.sfxOut.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.05);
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
    o.connect(g).connect(this.sfxOut!);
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
    src.connect(f).connect(g).connect(this.sfxOut!);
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

  /** Soft rain loop behind the night music. */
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
    rg.gain.value = 0.018; // rain stays in the background, under the music
    rain.connect(lp).connect(rg).connect(this.sfxOut!);
    rain.start();
    this.ambience = { stop: () => rain.stop() };
  }
  stopAmbience(): void {
    this.ambience?.stop();
    this.ambience = null;
  }

  // ---------------------------------------------------------------- menu music
  private music: { timer: number; bus: GainNode; track: Track } | null = null;

  get musicPlaying(): boolean {
    return this.music !== null;
  }

  /**
   * Gentle, slightly eerie chiptune loop for the title screen, in the spirit of 2000s flash-game menus.
   * A minor: Am · Am · F · F · C · G · E · E, with pulse-wave lead, triangle arpeggios, bass and a tape-ish echo.
   */
  startMusic(track: Track = MENU): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    if (this.music?.track === track) return;
    this.stopMusic();
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, ctx.currentTime);
    bus.gain.exponentialRampToValueAtTime(track.volume, ctx.currentTime + 1.5);
    const delay = ctx.createDelay();
    delay.delayTime.value = 0.33;
    const fb = ctx.createGain();
    fb.gain.value = 0.28;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3200;
    bus.connect(lp).connect(this.musicOut!);
    bus.connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(wet).connect(lp);

    // 25% pulse wave: the classic handheld-console lead.
    const n = 32;
    const real = new Float32Array(n);
    const imag = new Float32Array(n);
    for (let k = 1; k < n; k++) imag[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25);
    const pulse = ctx.createPeriodicWave(real, imag);

    const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
    const { chords: CH, bass: BASS, melody: MEL, arp: ARP } = track;
    const step = 60 / track.bpm / 2; // eighth notes
    const len = CH.length * 8;

    const note = (freq: number, t: number, dur: number, type: OscillatorType | 'pulse', vol: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      if (type === 'pulse') o.setPeriodicWave(pulse);
      else o.type = type;
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(bus);
      o.start(t);
      o.stop(t + dur + 0.05);
    };
    const hat = (t: number) => {
      const len = Math.floor(ctx.sampleRate * 0.03);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const s = ctx.createBufferSource();
      s.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 7000;
      const g = ctx.createGain();
      g.gain.value = 0.035;
      s.connect(f).connect(g).connect(bus);
      s.start(t);
    };

    let i = 0;
    let next = ctx.currentTime + 0.1;
    const schedule = () => {
      while (next < ctx.currentTime + 0.2) {
        const s = i % len;
        const bar = Math.floor(s / 8);
        const loop = Math.floor(i / len);
        const a = ARP[s % 8];
        if (a >= 0) note(midi(CH[bar][a] + 12), next, step * track.arpLen, 'triangle', 0.07);
        if (s % track.bassEvery === 0) note(midi(BASS[bar]), next, step * track.bassEvery * 0.9, 'triangle', 0.13);
        if (track.hats && s % 2 === 1) hat(next);
        // The first loop is just the groove; the melody joins after, then rests every third loop.
        if (loop % 3 !== 0 && MEL[s]) note(midi(MEL[s]), next, step * track.leadLen, 'pulse', 0.045);
        next += step;
        i++;
      }
    };
    schedule();
    this.music = { timer: window.setInterval(schedule, 40), bus, track };
  }

  stopMusic(): void {
    const m = this.music;
    if (!m || !this.ctx) return;
    this.music = null;
    clearInterval(m.timer);
    const t = this.ctx.currentTime;
    m.bus.gain.cancelScheduledValues(t);
    m.bus.gain.setValueAtTime(Math.max(0.0001, m.bus.gain.value), t);
    m.bus.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    window.setTimeout(() => m.bus.disconnect(), 900);
  }
}

export const sfx = new Sfx();
