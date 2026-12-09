// Generated music (spec §26, D-059): no audio files, everything is synthesised with WebAudio.
//
// Two worlds:
//  - ground: a warm lo-fi piece in the lab. Every era has its own key and chord progression, and the arrangement
//    grows with the system: pad and electric piano at first, then bass, a melody, hi-hats, drums.
//  - deep space (final mission): cruise (vast pads and bells), the storm (a minor ostinato, drums and solar wind
//    that follow the particle flux; radio blackouts muffle it), safe mode (a lone beacon) and the ending (a hopeful
//    theme in D major).
//
// Scenes crossfade. The class only schedules notes: the caller drives it with fill(until), which lets the same code
// run live (AudioEngine, every 50 ms) and offline (OfflineAudioContext, for level measurements).

export type MusicScene = 'ground' | 'cruise' | 'storm' | 'safe' | 'ending';
export interface MusicCues {
  scene: MusicScene;
  era: number;            // ground: key, progression and arrangement
  fan: boolean;           // ground: fan hum on the board
  flux: number;           // storm: particle flux (0..~1.2)
  wave: string | null;    // storm: phase id
  blackout: boolean;      // storm: radio blackout muffles the music
}

const NOTE = (n: number) => 440 * 2 ** ((n - 69) / 12);
const SCENES: MusicScene[] = ['ground', 'cruise', 'storm', 'safe', 'ending'];
const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

// ---------------------------------------------------------------- ground
const GROUND_STEP = 60 / 84 / 4;                                 // a sixteenth at 84 BPM
const KEYS = [48, 50, 53, 45, 52, 43];                           // C, D, F, A, E, G: one key per era
const CH = {
  I: [0, 4, 7, 11, 14], ii: [2, 5, 9, 12, 16], iii: [4, 7, 11, 14], IV: [5, 9, 12, 16, 19],
  V: [7, 11, 14, 17], Vs: [7, 12, 14, 17], vi: [9, 12, 16, 19, 23],
};
const PROGS: number[][][] = [
  [CH.I, CH.IV, CH.I, CH.IV],            // era 1: a breadboard and one sensor, calm
  [CH.I, CH.vi, CH.IV, CH.Vs],
  [CH.vi, CH.IV, CH.I, CH.V],
  [CH.ii, CH.V, CH.I, CH.vi],
  [CH.IV, CH.V, CH.iii, CH.vi],
  [CH.IV, CH.I, CH.V, CH.vi],            // era 6: the custom ASIC, the widest
];
const ARP = [0, 1, 2, 3, 2, 1, 2, 3, 4, 3, 2, 1];

/** Root, third, fifth and seventh folded into one octave above `base` (a soft, close voicing). */
export function closeVoicing(base: number, chord: number[]): number[] {
  return [...new Set(chord.slice(0, 4).map((i) => base + (((i % 12) + 12) % 12)))].sort((a, b) => a - b);
}

// ---------------------------------------------------------------- deep space (key of D)
const SPACE_KEY = 50;
const SPACE_PROG = [[0, 7, 14, 16], [-3, 4, 7, 14], [-7, 0, 4, 11], [-5, 2, 9, 14]];      // Dmaj9, Bm11, Gmaj7#11, Asus2
const STORM_PROG = [[0, 7, 14, 15], [-4, 3, 7, 12], [1, 8, 13, 17], [-2, 5, 10, 14]];     // Dm(add9), Bb, Eb (bII), C
const SPACE_PENTA = [0, 2, 4, 7, 9];
const CRUISE_STEP = 0.4;
const STORM_STEP = 0.15;                                         // a sixteenth at 100 BPM
const SAFE_STEP = 0.5;
const ENDING_STEP = 0.5;
/** The ending theme: [eighth step within the 4-bar cycle, MIDI note, length in eighths]. */
const ENDING_THEME: [number, number, number][] = [
  [0, 78, 4], [4, 81, 2], [6, 79, 2],
  [8, 78, 4], [12, 76, 4],
  [16, 74, 3], [19, 76, 1], [20, 78, 4],
  [24, 76, 6], [30, 69, 2],
];

interface Bus { dry: GainNode; rev: GainNode; dly: GainNode; filter: BiquadFilterNode }

export class Music {
  readonly output: GainNode;
  private readonly ctx: BaseAudioContext;
  private readonly noise: AudioBuffer;
  private readonly buses = {} as Record<MusicScene, Bus>;
  private readonly delay: DelayNode;
  private readonly open: number;                                   // a lowpass that lets everything through
  private scene: MusicScene | null = null;
  private cues: MusicCues = { scene: 'ground', era: 1, fan: false, flux: 0, wave: null, blackout: false };
  private playing = false;
  private nextAt = 0;
  private step = 0;
  private era = 1;
  private arpI = 0;
  private motif: number[] = [];
  private wind: { src: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode; lfo: OscillatorNode } | null = null;
  private hum: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

  constructor(ctx: BaseAudioContext, noise: AudioBuffer) {
    this.ctx = ctx;
    this.noise = noise;
    this.open = Math.min(20000, ctx.sampleRate / 2 - 100);
    // glue: a gentle compressor so that the quiet scenes and the full storm sit at a similar loudness
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    comp.attack.value = 0.02;
    comp.release.value = 0.3;
    const makeup = ctx.createGain();
    makeup.gain.value = 1.6;
    this.output = ctx.createGain();
    comp.connect(makeup).connect(this.output);
    const room = this.reverb(2.2, 2.6);
    const space = this.reverb(5.5, 2.2);
    room.connect(comp);
    space.connect(comp);
    // a dark feedback delay (echoes of the piano and the bells)
    this.delay = ctx.createDelay(2);
    this.delay.delayTime.value = GROUND_STEP * 3;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2400;
    this.delay.connect(tone).connect(fb).connect(this.delay);
    tone.connect(comp);
    for (const name of SCENES) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = this.open;
      filter.Q.value = 0.5;
      filter.connect(comp);
      const mk = (to: AudioNode) => { const g = ctx.createGain(); g.gain.value = 0; g.connect(to); return g; };
      this.buses[name] = { dry: mk(filter), rev: mk(name === 'ground' ? room : space), dly: mk(this.delay), filter };
    }
  }

  start(): void {
    if (this.playing) return;
    this.playing = true;
    this.scene = null;
    this.set(this.cues);
  }

  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    const now = this.ctx.currentTime;
    for (const name of SCENES) this.fade(name, 0, now, 0.4);
    this.scene = null;
    this.updateWind();
    this.updateHum();
  }

  /** Called whenever the game state may have changed the music (cheap when nothing did). */
  set(cues: MusicCues): void {
    this.cues = cues;
    if (!this.playing) return;
    if (cues.scene !== this.scene) this.switchTo(cues.scene);
    const now = this.ctx.currentTime;
    this.buses.storm.filter.frequency.setTargetAtTime(cues.blackout ? 650 : this.open, now, 0.25);
    if (this.wind) {
      const I = clamp(cues.flux, 0, 1.2);
      this.wind.filter.frequency.setTargetAtTime(280 + 1500 * I, now, 0.8);
      this.wind.gain.gain.setTargetAtTime(0.025 + 0.11 * I, now, 0.8);
    }
    this.updateHum();
  }

  /** Schedule every note that starts before `until` (audio-clock seconds). */
  fill(until: number): void {
    if (!this.playing || !this.scene) return;
    while (this.nextAt < until) {
      const s = this.step++;
      const t = this.nextAt;
      switch (this.scene) {
        case 'ground': this.ground(s, t); this.nextAt += GROUND_STEP; break;
        case 'cruise': this.cruise(s, t); this.nextAt += CRUISE_STEP; break;
        case 'storm': this.storm(s, t); this.nextAt += STORM_STEP; break;
        case 'safe': this.safe(s, t); this.nextAt += SAFE_STEP; break;
        case 'ending': this.ending(s, t); this.nextAt += ENDING_STEP; break;
      }
    }
  }

  // ---------------------------------------------------------------- scenes
  private switchTo(next: MusicScene): void {
    const now = this.ctx.currentTime;
    const first = this.scene === null;
    for (const name of SCENES) if (name !== next) this.fade(name, 0, now, first ? 0.05 : 0.9);
    this.fade(next, 1, now, first ? 0.05 : 0.7);
    this.scene = next;
    this.step = 0;
    this.arpI = 0;
    this.era = clamp(Math.round(this.cues.era), 1, 6);
    this.nextAt = now + (first ? 0.1 : 0.6);
    this.delay.delayTime.setValueAtTime(next === 'ground' ? GROUND_STEP * 3 : next === 'storm' ? STORM_STEP * 3 : 0.6, now);
    this.updateWind();
    this.updateHum();
  }

  private fade(name: MusicScene, to: number, at: number, tau: number): void {
    const b = this.buses[name];
    for (const g of [b.dry, b.rev, b.dly]) {
      g.gain.cancelScheduledValues(at);
      g.gain.setTargetAtTime(to, at, tau);
    }
  }

  private ground(s: number, t0: number): void {
    const bus = this.buses.ground;
    const pos = s % 16, bar = Math.floor(s / 16), cycle = Math.floor(bar / 4);
    if (pos === 0 && bar % 4 === 0) this.era = clamp(Math.round(this.cues.era), 1, 6);   // the key changes on a cycle
    const era = this.era;
    const key = KEYS[era - 1];
    const chord = PROGS[era - 1][bar % 4];
    const t = t0 + (pos % 2 === 1 ? GROUND_STEP * 0.18 : 0);                             // lazy swing
    const voicing = closeVoicing(key + 12, chord);
    const melodyCycle = era >= 2 && cycle % 2 === 1;
    const quarter = pos % 4 === 0, eighth = pos % 2 === 0;
    if (pos === 0) {
      this.pad(bus, [...voicing, key + (chord[0] % 12)], t, GROUND_STEP * 16, { gain: 0.15, cutoff: 650 + era * 170, attack: 0.5, release: 1.1, rev: 0.5, wave: 'sawtooth' });
      if (bar % 8 === 0) this.makeMotif(key);
    }
    // electric piano arpeggio: quarters early on and under the melody, eighths later, a few sixteenths at the end
    const arp = era < 3 || melodyCycle ? quarter && Math.random() < 0.9 : eighth || (era >= 5 && Math.random() < 0.2);
    if (arp) {
      const tones = voicing.map((n) => n + 12);
      const n = tones[ARP[this.arpI++ % ARP.length] % tones.length];
      this.ep(bus, n, t, (quarter ? 0.8 : 0.55) * (0.85 + Math.random() * 0.3), { dur: 1.5, gain: 0.2, rev: 0.25, dly: 0.2 });
    }
    if (melodyCycle) {
      const m = this.motif[(bar % 4) * 16 + pos];
      if (m) this.ep(bus, m, t, 0.95, { dur: 2.4, gain: 0.26, rev: 0.35, dly: 0.32 });
    }
    if (era >= 2) {
      const root = key - 12 + (((chord[0] % 12) + 12) % 12);
      if (pos === 0) this.bass(bus, root, t, GROUND_STEP * 7, 0.95);
      if (era >= 3 && pos === 10) this.bass(bus, root, t, GROUND_STEP * 3, 0.65);
      if (era >= 5 && pos === 14 && Math.random() < 0.5) this.bass(bus, root + 12, t, GROUND_STEP * 1.5, 0.45);
    }
    if (era >= 3 && eighth) this.hat(bus, t, pos % 4 === 2 ? 0.8 : 0.5);
    if (era >= 5 && !eighth && Math.random() < 0.25) this.hat(bus, t, 0.3);
    if (era >= 4) {
      if (pos === 0 || pos === 10 || (era >= 6 && pos === 7 && Math.random() < 0.35)) this.kick(bus, t, pos === 0 ? 1 : 0.75);
      if (pos === 4 || pos === 12) this.rim(bus, t, 0.85);
    }
  }

  /** A two-bar phrase answered by a variation of itself, on the major pentatonic of the key. */
  private makeMotif(key: number): void {
    const range: number[] = [];
    for (const o of [24, 36]) for (const p of [0, 2, 4, 7, 9]) range.push(key + o + p);
    let i = 3 + Math.floor(Math.random() * 3);
    const m = new Array<number>(64).fill(0);
    for (let p = 0; p < 28; p += 2) {
      if (Math.random() < (p % 8 === 0 ? 0.75 : 0.35)) {
        i = clamp(i + pick([-2, -1, -1, 1, 1, 2]), 0, range.length - 1);
        m[p] = range[i];
      }
    }
    for (let p = 0; p < 24; p++) m[32 + p] = m[p];
    for (let p = 24; p < 28; p += 2) if (Math.random() < 0.6) { i = clamp(i + pick([-1, 1, -2]), 0, range.length - 1); m[32 + p] = range[i]; }
    this.motif = m;
  }

  private cruise(s: number, t: number): void {
    const bus = this.buses.cruise;
    const pos = s % 8, bar = Math.floor(s / 8);
    const chord = SPACE_PROG[bar % 4];
    if (pos === 0) {
      this.pad(bus, chord.map((i) => SPACE_KEY + 12 + i), t, CRUISE_STEP * 8, { gain: 0.16, cutoff: 1500, attack: 1.4, release: 2.4, rev: 0.75, wave: 'triangle' });
      if (bar % 2 === 0) this.sub(bus, SPACE_KEY - 12 + (((chord[0] % 12) + 12) % 12), t, CRUISE_STEP * 16, 0.7);
    }
    if (Math.random() < (pos % 2 === 0 ? 0.22 : 0.1)) {
      const n = SPACE_KEY + pick([24, 36]) + pick(SPACE_PENTA);
      this.bell(bus, n, t, 0.5 + Math.random() * 0.5, { dur: 4.5, gain: 0.11, rev: 0.85, dly: 0.35 });
    }
  }

  private storm(s: number, t: number): void {
    const bus = this.buses.storm;
    const pos = s % 16, bar = Math.floor(s / 16);
    const I = clamp(this.cues.flux, 0, 1.2);
    const wave = this.cues.wave ?? 'alert';
    const chord = STORM_PROG[bar % 4];
    const low = SPACE_KEY - 12 + (((chord[0] % 12) + 12) % 12);
    if (pos === 0) {
      this.pad(bus, chord.map((i) => SPACE_KEY + 12 + i), t, STORM_STEP * 16, { gain: 0.1 + 0.07 * I, cutoff: 500 + 1500 * I, attack: 0.25, release: 0.9, rev: 0.5, wave: 'sawtooth' });
      this.sub(bus, low - 12, t, STORM_STEP * 16, 0.55 + 0.35 * I);
    }
    // the ostinato: denser and brighter with the flux, darker while the radiators face the Sun
    const dense = wave === 'latchup' || wave === 'cme';
    const every = wave === 'alert' || wave === 'recovery' ? 4 : 2;
    const hit = pos % every === 0 || (dense && Math.random() < 0.45 * I);
    if (hit) {
      const n = pos === 6 || pos === 14 ? low + 7 : low;
      const cutoff = (wave === 'attitude' ? 220 : 320) + 2300 * I * (wave === 'attitude' ? 0.4 : 1);
      this.pulse(bus, n, t, pos % 4 === 0 ? 0.9 : 0.55, cutoff, Math.max(0.35, I));
    }
    if (wave === 'cme') {
      if (pos === 0 || pos === 3 || pos === 8 || pos === 11) this.kick(bus, t, pos === 0 || pos === 8 ? 1 : 0.7);
      if (pos === 4 || pos === 12) this.impact(bus, t, 0.8);
      if (pos % 2 === 0) this.hat(bus, t, 0.35 + 0.25 * (pos % 4 === 2 ? 1 : 0));
    } else if (wave === 'latchup') {
      if (pos === 0 || pos === 8) this.kick(bus, t, 0.85);
      if (pos === 12) this.impact(bus, t, 0.5);
      if (pos === 14 && Math.random() < 0.5) this.bell(bus, SPACE_KEY + 37, t, 0.6, { dur: 2.2, gain: 0.07, rev: 0.6, dly: 0.3 });   // a dissonant flat-second sting
    } else if (wave === 'proton') {
      if (pos === 0 && I > 0.45) this.kick(bus, t, 0.7);
      if (pos % 4 === 2) this.hat(bus, t, 0.3);
    } else if (wave === 'attitude') {
      if (pos === 0) this.kick(bus, t, 0.55);
      if (pos === 8 && Math.random() < 0.6) this.bell(bus, SPACE_KEY + 24 + pick([0, 3, 7]), t, 0.5, { dur: 3, gain: 0.08, rev: 0.7, dly: 0.3 });
    }
  }

  private safe(s: number, t: number): void {
    const bus = this.buses.safe;
    const pos = s % 16;
    if (pos === 0) this.pad(bus, [SPACE_KEY, SPACE_KEY + 7, SPACE_KEY + 15], t, SAFE_STEP * 16, { gain: 0.09, cutoff: 600, attack: 2, release: 3, rev: 0.6, wave: 'triangle' });
    if (pos % 5 === 0) this.ping(bus, t);
  }

  private ending(s: number, t: number): void {
    const bus = this.buses.ending;
    const pos = s % 8, bar = Math.floor(s / 8), cycle = Math.floor(bar / 4);
    const chord = SPACE_PROG[bar % 4];
    if (pos === 0) {
      this.pad(bus, chord.map((i) => SPACE_KEY + 12 + i), t, ENDING_STEP * 8, { gain: 0.17, cutoff: 1900, attack: 1.1, release: 2.6, rev: 0.7, wave: 'sawtooth' });
      this.sub(bus, SPACE_KEY - 12 + (((chord[0] % 12) + 12) % 12), t, ENDING_STEP * 8, 0.6);
    }
    const tones = closeVoicing(SPACE_KEY + 24, chord);
    if (Math.random() < 0.7) this.ep(bus, tones[(s + bar) % tones.length], t, 0.45 + Math.random() * 0.2, { dur: 2, gain: 0.13, rev: 0.45, dly: 0.25 });
    if (cycle % 3 !== 2) {
      const step = (bar % 4) * 8 + pos;
      for (const [at, n, len] of ENDING_THEME) {
        if (at !== step) continue;
        this.bell(bus, n, t, 0.9, { dur: 1.2 + len * ENDING_STEP, gain: 0.13, rev: 0.6, dly: 0.25 });
        this.ep(bus, n - 12, t, 0.5, { dur: 1 + len * ENDING_STEP, gain: 0.12, rev: 0.4, dly: 0 });
      }
    }
  }

  // ---------------------------------------------------------------- continuous layers
  private updateWind(): void {
    const ctx = this.ctx;
    const want = this.playing && this.scene === 'storm';
    if (want && !this.wind) {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 0.8;
      filter.frequency.value = 400;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const depth = ctx.createGain();
      depth.gain.value = 260;
      lfo.connect(depth).connect(filter.frequency);
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(0.03, ctx.currentTime, 1.5);
      src.connect(filter).connect(gain).connect(this.buses.storm.dry);
      src.start();
      lfo.start();
      this.wind = { src, filter, gain, lfo };
    } else if (!want && this.wind) {
      const w = this.wind;
      w.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.6);
      w.src.stop(ctx.currentTime + 3);
      w.lfo.stop(ctx.currentTime + 3);
      this.wind = null;
    }
  }

  private updateHum(): void {
    const ctx = this.ctx;
    const want = this.playing && this.scene === 'ground' && this.cues.fan;
    if (want && !this.hum) {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 240;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(0.06, ctx.currentTime, 1.5);
      src.connect(f).connect(gain).connect(this.buses.ground.dry);
      src.start();
      this.hum = { src, gain };
    } else if (!want && this.hum) {
      const h = this.hum;
      h.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
      h.src.stop(ctx.currentTime + 2);
      this.hum = null;
    }
  }

  // ---------------------------------------------------------------- instruments
  private send(bus: Bus, node: AudioNode, rev: number, dly = 0): void {
    node.connect(bus.dry);
    for (const [amount, to] of [[rev, bus.rev], [dly, bus.dly]] as const) {
      if (amount <= 0) continue;
      const g = this.ctx.createGain();
      g.gain.value = amount;
      node.connect(g).connect(to);
    }
  }

  private osc(type: OscillatorType, freq: number, t: number, end: number, detune = 0): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    o.start(t);
    o.stop(end);
    return o;
  }

  private pad(bus: Bus, notes: number[], t: number, dur: number, o: { gain: number; cutoff: number; attack: number; release: number; rev: number; wave: OscillatorType }): void {
    const ctx = this.ctx;
    const end = t + dur + o.release + 0.05;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = o.cutoff;
    f.Q.value = 0.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.gain, t + o.attack);
    g.gain.setValueAtTime(o.gain, t + dur);
    g.gain.linearRampToValueAtTime(0, t + dur + o.release);
    f.connect(g);
    this.send(bus, g, o.rev);
    const per = 1 / Math.sqrt(notes.length * 2);
    for (const n of notes) {
      for (const d of [-8, 8]) {
        const og = ctx.createGain();
        og.gain.value = per;
        this.osc(o.wave, NOTE(n), t, end, d + (Math.random() - 0.5) * 6).connect(og).connect(f);
      }
    }
  }

  /** FM electric piano: a soft bell-like attack ("tine") over a warm body. */
  private ep(bus: Bus, midi: number, t: number, vel: number, o: { dur: number; gain: number; rev: number; dly: number }): void {
    const ctx = this.ctx;
    const f0 = NOTE(midi);
    const end = t + o.dur + 0.05;
    const car = this.osc('sine', f0, t, end);
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(f0 * 1.4 * vel, t);
    mg.gain.exponentialRampToValueAtTime(f0 * 0.12, t + 0.6);
    this.osc('sine', f0, t, end).connect(mg).connect(car.frequency);
    if (f0 * 14 < ctx.sampleRate * 0.4) {
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(f0 * 0.45 * vel, t);
      tg.gain.exponentialRampToValueAtTime(0.01, t + 0.07);
      this.osc('sine', f0 * 14, t, t + 0.12).connect(tg).connect(car.frequency);
    }
    const a = ctx.createGain();
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(o.gain * vel, t + 0.006);
    a.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    car.connect(a);
    this.send(bus, a, o.rev, o.dly);
  }

  /** FM bell with an inharmonic partial and a long tail. */
  private bell(bus: Bus, midi: number, t: number, vel: number, o: { dur: number; gain: number; rev: number; dly: number }): void {
    const ctx = this.ctx;
    const f0 = NOTE(midi);
    const end = t + o.dur + 0.05;
    const car = this.osc('sine', f0, t, end);
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(f0 * 2 * vel, t);
    mg.gain.exponentialRampToValueAtTime(f0 * 0.05, t + o.dur * 0.6);
    this.osc('sine', f0 * 3.5, t, end).connect(mg).connect(car.frequency);
    const a = ctx.createGain();
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(o.gain * vel, t + 0.004);
    a.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    car.connect(a);
    this.send(bus, a, o.rev, o.dly);
  }

  private bass(bus: Bus, midi: number, t: number, dur: number, vel: number): void {
    const ctx = this.ctx;
    const end = t + dur + 0.2;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 520;
    const a = ctx.createGain();
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(0.42 * vel, t + 0.012);
    a.gain.setTargetAtTime(0.25 * vel, t + 0.05, 0.3);
    a.gain.setTargetAtTime(0.0001, t + dur, 0.06);
    f.connect(a);
    this.send(bus, a, 0.05);
    this.osc('sine', NOTE(midi), t, end).connect(f);
    const tri = ctx.createGain();
    tri.gain.value = 0.35;
    this.osc('triangle', NOTE(midi), t, end).connect(tri).connect(f);
  }

  private sub(bus: Bus, midi: number, t: number, dur: number, vel: number): void {
    const a = this.ctx.createGain();
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(0.22 * vel, t + 0.6);
    a.gain.setValueAtTime(0.22 * vel, t + dur);
    a.gain.linearRampToValueAtTime(0, t + dur + 0.8);
    this.send(bus, a, 0);
    this.osc('sine', NOTE(midi), t, t + dur + 0.9).connect(a);
  }

  private kick(bus: Bus, t: number, vel: number): void {
    const ctx = this.ctx;
    const o = this.osc('sine', 115, t, t + 0.5);
    o.frequency.setValueAtTime(115, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    const a = ctx.createGain();
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(0.75 * vel, t + 0.004);
    a.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o.connect(a);
    this.send(bus, a, 0.04);
  }

  private noiseHit(bus: Bus, t: number, type: BiquadFilterType, freq: number, q: number, gain: number, dur: number, rev: number): void {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const a = ctx.createGain();
    a.gain.setValueAtTime(gain, t);
    a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(a);
    this.send(bus, a, rev);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  private hat(bus: Bus, t: number, vel: number): void { this.noiseHit(bus, t, 'highpass', 7200, 0.7, 0.16 * vel, 0.05, 0.08); }

  private rim(bus: Bus, t: number, vel: number): void {
    this.noiseHit(bus, t, 'bandpass', 1900, 1.2, 0.32 * vel, 0.09, 0.18);
    const a = this.ctx.createGain();
    a.gain.setValueAtTime(0.12 * vel, t);
    a.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    this.osc('triangle', 290, t, t + 0.07).connect(a);
    this.send(bus, a, 0.1);
  }

  private impact(bus: Bus, t: number, vel: number): void { this.noiseHit(bus, t, 'bandpass', 1100, 0.6, 0.3 * vel, 0.22, 0.35); }

  private pulse(bus: Bus, midi: number, t: number, vel: number, cutoff: number, len: number): void {
    const ctx = this.ctx;
    const dur = 0.12 + 0.1 * len;
    const end = t + dur + 0.05;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 4;
    f.frequency.setValueAtTime(cutoff * 3, t);
    f.frequency.exponentialRampToValueAtTime(cutoff, t + 0.14);
    const a = ctx.createGain();
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(0.2 * vel, t + 0.004);
    a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(a);
    this.send(bus, a, 0.12, 0.08);
    this.osc('sawtooth', NOTE(midi), t, end).connect(f);
    const sq = ctx.createGain();
    sq.gain.value = 0.5;
    this.osc('square', NOTE(midi), t, end, 9).connect(sq).connect(f);
  }

  /** Safe mode: the probe's beacon, a lone ping with a long echo. */
  private ping(bus: Bus, t: number): void {
    const a = this.ctx.createGain();
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(0.12, t + 0.004);
    a.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    this.osc('sine', 1568, t, t + 0.75).connect(a);
    const b = this.ctx.createGain();
    b.gain.value = 0.25;
    this.osc('sine', 2352, t, t + 0.75).connect(b).connect(a);
    this.send(bus, a, 0.7, 0.45);
  }

  /** A synthetic room or hall: decaying stereo noise as the impulse response. */
  private reverb(seconds: number, curve: number): ConvolverNode {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** curve;
    }
    const c = ctx.createConvolver();
    c.buffer = ir;
    return c;
  }
}
