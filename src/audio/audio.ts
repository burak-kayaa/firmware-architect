// Synthesised audio (spec §26): short, soft effects and generated music (src/audio/music.ts).
// Everything is generated with WebAudio oscillators and noise: no audio files, nothing to download.
// Effects and music have separate switches and the music its own level; nothing plays before the first user gesture.

import { Music, type MusicCues } from './music.ts';

export type Sfx = 'click' | 'install' | 'installFw' | 'error' | 'alert' | 'unlock' | 'era' | 'achievement' | 'fix' | 'research'
  | 'hover' | 'hoverPart' | 'miniGood' | 'miniBad' | 'miniTick' | 'miniStage' | 'rumble';

const LOOKAHEAD = 0.35;          // seconds of music scheduled ahead of the audio clock
const MUSIC_LEVEL = 0.3;         // music at 100 % music volume: about -18 dBFS RMS, effects peak above it

const NOTE = (n: number) => 440 * 2 ** ((n - 69) / 12);   // MIDI note -> Hz

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private music: Music | null = null;
  private musicTimer: number | undefined;
  private long: GainNode | null = null;      // the one long effect (the rocket), so that it can be cut short
  private lastPlayed: Partial<Record<Sfx, number>> = {};
  private cues: MusicCues = { scene: 'ground', era: 1, fan: false, flux: 0, wave: null, blackout: false };
  sfxOn = true;
  musicOn = false;
  volume = 0.6;
  musicVolume = 0.8;

  /** Call from a user gesture: browsers only allow audio after one. */
  unlock(): void {
    // not only 'suspended': iOS also reports 'interrupted' after a call or a switch of apps
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => { /* the next gesture tries again */ }); return; }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.attach(ctx);
    if (this.musicOn) this.startMusic();
  }

  /** Build the graph on a context: effects and music into the master level, then a limiter. Also used offline. */
  attach(ctx: BaseAudioContext): void {
    this.ctx = ctx as AudioContext;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;
    limiter.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(limiter);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 1.5;
    this.sfxBus.connect(this.master);
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) >>> 0; d[i] = (seed / 0xffffffff) * 2 - 1; }
    this.music = new Music(ctx, this.noise);
    this.music.output.gain.value = MUSIC_LEVEL * this.musicVolume;
    this.music.output.connect(this.master);
  }

  configure(o: { sfx: boolean; music: boolean; volume: number; musicVolume: number }): void {
    this.sfxOn = o.sfx;
    this.volume = o.volume;
    this.musicVolume = o.musicVolume;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(o.volume, this.ctx.currentTime, 0.05);
    if (this.music && this.ctx) this.music.output.gain.setTargetAtTime(MUSIC_LEVEL * o.musicVolume, this.ctx.currentTime, 0.05);
    if (o.music !== this.musicOn) {
      this.musicOn = o.music;
      if (o.music) this.startMusic(); else this.stopMusic();
    }
  }

  play(name: Sfx): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxOn || !this.sfxBus || ctx.state !== 'running') return;
    const now = performance.now();
    const minGap: Partial<Record<Sfx, number>> = { click: 110, alert: 10_000, error: 250, install: 60, installFw: 60, hover: 45, hoverPart: 70, miniTick: 60, miniBad: 80, miniGood: 40 };
    if (now - (this.lastPlayed[name] ?? -1e9) < (minGap[name] ?? 0)) return;
    this.lastPlayed[name] = now;
    this.playAt(name, ctx.currentTime + 0.005);
  }

  private playAt(name: Sfx, t: number): void {
    const jitter = 1 + (Math.random() - 0.5) * 0.1;
    switch (name) {
      case 'hover':
        // a barely-there tick when the pointer reaches something clickable
        this.tone('sine', 2500 * jitter, t, 0.022, 0.035, 2300);
        break;
      case 'hoverPart':
        // a soft two-step blip for a component on the board
        this.tone('triangle', 1250 * jitter, t, 0.03, 0.05);
        this.tone('triangle', 1660 * jitter, t + 0.03, 0.04, 0.04);
        break;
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
      case 'miniGood':
        this.tone('triangle', 1175, t, 0.05, 0.13);
        this.tone('triangle', 1568, t + 0.05, 0.08, 0.12);
        break;
      case 'miniBad':
        this.tone('square', 185, t, 0.1, 0.07, 130);
        break;
      case 'miniTick':
        this.tone('sine', 900 * jitter, t, 0.04, 0.09);
        break;
      case 'miniStage':
        this.burst(t, 0.35, 0.2, 320);
        this.tone('triangle', 240, t, 0.25, 0.13, 480);
        break;
      case 'rumble':
        this.rumble(t, 5.5);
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

  /** Engines: low noise that swells at ignition and fades as the rocket leaves the air behind. */
  private rumble(t: number, dur: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(90, t);
    f.frequency.exponentialRampToValueAtTime(420, t + 1);
    f.frequency.exponentialRampToValueAtTime(110, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.7);
    g.gain.setValueAtTime(0.5, t + 2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const cut = ctx.createGain();
    src.connect(f).connect(g).connect(cut).connect(this.sfxBus!);
    src.start(t);
    src.stop(t + dur + 0.05);
    this.long = cut;
  }

  /** Cut the long effect short. */
  hush(): void {
    if (this.ctx && this.long) this.long.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    this.long = null;
  }

  // ---- music (src/audio/music.ts) ----
  private startMusic(): void {
    if (!this.ctx || !this.music || this.musicTimer !== undefined) return;
    this.music.set(this.cues);
    this.music.start();
    this.music.fill(this.ctx.currentTime + LOOKAHEAD);
    this.musicTimer = window.setInterval(() => {
      if (this.ctx && this.ctx.state === 'running') this.music?.fill(this.ctx.currentTime + LOOKAHEAD);
    }, 50);
  }

  private stopMusic(): void {
    if (this.musicTimer !== undefined) window.clearInterval(this.musicTimer);
    this.musicTimer = undefined;
    this.music?.stop();
  }

  /** What the music should play: the lab of the current era, or a scene of the final mission. */
  setMusic(cues: MusicCues): void {
    const c = this.cues;
    if (c.scene === cues.scene && c.era === cues.era && c.fan === cues.fan && c.wave === cues.wave && c.blackout === cues.blackout
      && Math.abs(c.flux - cues.flux) < 0.01) return;
    this.cues = cues;
    this.music?.set(cues);
  }
}
