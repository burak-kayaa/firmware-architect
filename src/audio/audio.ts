// Synthesised audio (spec §26): short, soft effects and a quiet generative ambience.
// Everything is generated with WebAudio oscillators and noise: no audio files, nothing to download.
// Effects and music have separate switches; nothing plays before the first user gesture.

export type Sfx = 'click' | 'install' | 'installFw' | 'error' | 'alert' | 'unlock' | 'era' | 'achievement' | 'fix' | 'research';

const NOTE = (n: number) => 440 * 2 ** ((n - 69) / 12);   // MIDI note -> Hz

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private musicTimer: number | undefined;
  private nextNoteAt = 0;
  private step = 0;
  private lastPlayed: Partial<Record<Sfx, number>> = {};
  private hum: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  sfxOn = true;
  musicOn = false;
  volume = 0.6;
  era = 1;
  fan = false;

  /** Call from a user gesture: browsers only allow audio after one. */
  unlock(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = 0.5;
    this.sfxBus.connect(this.master);
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = 0.18;
    this.musicBus.connect(this.master);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) >>> 0; d[i] = (seed / 0xffffffff) * 2 - 1; }
    if (this.musicOn) this.startMusic();
  }

  configure(o: { sfx: boolean; music: boolean; volume: number }): void {
    this.sfxOn = o.sfx;
    this.volume = o.volume;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(o.volume, this.ctx.currentTime, 0.05);
    if (o.music !== this.musicOn) {
      this.musicOn = o.music;
      if (o.music) this.startMusic(); else this.stopMusic();
    }
  }

  play(name: Sfx): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxOn || !this.sfxBus || ctx.state !== 'running') return;
    const now = performance.now();
    const minGap: Partial<Record<Sfx, number>> = { click: 110, alert: 10_000, error: 250, install: 60, installFw: 60 };
    if (now - (this.lastPlayed[name] ?? -1e9) < (minGap[name] ?? 0)) return;
    this.lastPlayed[name] = now;
    const t = ctx.currentTime + 0.005;
    const jitter = 1 + (Math.random() - 0.5) * 0.1;
    switch (name) {
      case 'click':
        this.tone('triangle', 1900 * jitter, t, 0.025, 0.12);
        this.burst(t, 0.012, 0.08, 4000);
        break;
      case 'install':
        this.tone('square', 660, t, 0.05, 0.08);
        this.tone('square', 990, t + 0.06, 0.07, 0.08);
        this.burst(t + 0.02, 0.12, 0.05, 3000);
        break;
      case 'installFw':
        this.tone('triangle', 880, t, 0.05, 0.14);
        this.tone('triangle', 1320, t + 0.055, 0.08, 0.14);
        break;
      case 'error':
        this.tone('square', 150, t, 0.14, 0.09, 110);
        break;
      case 'alert':
        this.tone('triangle', 330, t, 0.09, 0.16);
        this.tone('triangle', 220, t + 0.12, 0.14, 0.16);
        break;
      case 'fix':
        this.tone('triangle', 880, t, 0.06, 0.13);
        this.tone('triangle', 660, t + 0.07, 0.09, 0.13);
        break;
      case 'unlock':
      case 'research':
        [72, 76, 79].forEach((n, i) => this.tone('triangle', NOTE(n), t + i * 0.08, 0.16, 0.13));
        break;
      case 'achievement':
        [88, 91, 95, 100].forEach((n, i) => this.tone('sine', NOTE(n), t + i * 0.06, 0.2, 0.09));
        break;
      case 'era':
        [60, 64, 67, 72].forEach((n, i) => this.tone('square', NOTE(n), t + i * 0.13, 0.18, 0.06));
        [60, 64, 67, 72].forEach((n) => this.tone('triangle', NOTE(n), t + 0.55, 1.6, 0.07));
        break;
    }
  }

  private tone(type: OscillatorType, freq: number, t: number, dur: number, gain: number, endFreq?: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxBus!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private burst(t: number, dur: number, gain: number, freq: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 1.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus!);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  // ---- ambience: a slow pentatonic arpeggio over a soft drone, plus fan hum when the board has a fan ----
  private startMusic(): void {
    const ctx = this.ctx;
    if (!ctx || this.musicTimer !== undefined) return;
    this.nextNoteAt = ctx.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => this.schedule(), 100);
    this.updateHum();
  }

  private stopMusic(): void {
    if (this.musicTimer !== undefined) window.clearInterval(this.musicTimer);
    this.musicTimer = undefined;
    this.updateHum();
  }

  setBoard(era: number, fan: boolean): void {
    this.era = era;
    if (fan !== this.fan) { this.fan = fan; this.updateHum(); }
  }

  private updateHum(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const want = this.musicOn && this.fan;
    if (want && !this.hum) {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 260;
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      g.gain.setTargetAtTime(0.25, ctx.currentTime, 1.5);
      src.connect(f).connect(g).connect(this.musicBus);
      src.start();
      this.hum = { src, gain: g };
    } else if (!want && this.hum) {
      const h = this.hum;
      h.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4);
      h.src.stop(ctx.currentTime + 2);
      this.hum = null;
    }
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || ctx.state !== 'running') return;
    const roots = [57, 60, 62, 55, 59, 64];             // a different key for every era
    const root = roots[(this.era - 1) % roots.length];
    const scale = [0, 3, 5, 7, 10, 12, 15];
    const beat = 0.42;
    while (this.nextNoteAt < ctx.currentTime + 0.3) {
      const t = this.nextNoteAt;
      const s = this.step++;
      if (s % 16 === 0) {                                // drone: root and fifth, very soft
        for (const n of [root - 24, root - 17]) this.musicTone('triangle', NOTE(n), t, beat * 16, 0.05, 900);
      }
      if (s % 2 === 0 || Math.random() < 0.3) {
        const n = root + scale[(s * 3 + Math.floor(s / 8)) % scale.length] + (s % 32 >= 16 ? 12 : 0);
        this.musicTone('square', NOTE(n), t, beat * 0.9, 0.025, 1400);
      }
      this.nextNoteAt += beat;
    }
  }

  private musicTone(type: OscillatorType, freq: number, t: number, dur: number, gain: number, cutoff: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.4, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.musicBus!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}
