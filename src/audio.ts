/**
 * audio.ts — Arcade bubble-dragon audio engine.
 *
 * A self-contained Web Audio synthesizer in the spirit of a 1986 Taito arcade
 * board (YM2203-style FM lead, pulse bass, triangle arpeggios, noise drums).
 * All music is original, composed for this game. No samples, no dependencies.
 *
 * Public API is intentionally tiny: unlock(), sfx(), music(), update().
 */

export type SfxName =
  | 'blow' | 'pop' | 'jump' | 'trap' | 'kill' | 'item' | 'fruit'
  | 'extend' | 'death' | 'clear' | 'hurry' | 'start' | 'coin'
  | 'boss' | 'bossHit' | 'oneUp';

export type TrackName = 'title' | 'game' | 'boss' | 'clear' | 'dark';

/* ------------------------------------------------------------------ */
/* Note helpers                                                        */
/* ------------------------------------------------------------------ */

const SEMITONES: Record<string, number> = {
  C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11,
};

function noteToMidi(note: string): number {
  const m = /^([A-G])(#|b)?(-?\d+)$/.exec(note);
  if (!m) return -1;
  const letter = m[1];
  const accidental = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  const octave = parseInt(m[3], 10);
  const semitone = SEMITONES[letter];
  return (octave + 1) * 12 + semitone + accidental;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function hz(note: string): number {
  return midiToFreq(noteToMidi(note));
}

function tokens(seq: string[]): string[] {
  return seq.join(' ').trim().split(/\s+/);
}

function parseQuality(q: 'maj' | 'min' | 'dim'): number[] {
  if (q === 'min') return [0, 3, 7];
  if (q === 'dim') return [0, 3, 6];
  return [0, 4, 7];
}

/* ------------------------------------------------------------------ */
/* Music data                                                          */
/* ------------------------------------------------------------------ */

type Quality = 'maj' | 'min' | 'dim';
interface ChordSpec { root: string; quality: Quality }

interface TrackDef {
  bpm: number;
  bars: number;
  chords: ChordSpec[];
  lead: string[];
  drums: string;
  /** FM = singing arcade lead, pulse = thin square lead */
  voice: 'fm' | 'pulse' | 'both';
  /** extra octave doubling of the lead, quiet */
  double: boolean;
}

const GAME_LEAD = [
  'F#5 - - A5 - - F#5 - E5 - D5 - - - E5 -',
  'C#5 - - E5 - - C#5 - B4 - A4 - - - B4 -',
  'D5 - F#5 - B5 - A5 - F#5 - D5 - - - F#5 -',
  'G5 - - B5 - - A5 - G5 - F#5 - - - E5 -',
  'F#5 - - A5 - - F#5 - E5 - D5 - - - A4 -',
  'C#5 - - E5 - - A5 - G5 - F#5 - - - E5 -',
  'B4 - D5 - G5 - F#5 - E5 - D5 - B4 - - -',
  'A4 - C#5 - E5 - A5 - G5 - E5 - C#5 - - -',
];

const TITLE_LEAD = [
  'C5 - E5 - G5 - E5 - C6 - - - G5 - E5 -',
  'A5 - - - E5 - A5 - C6 - - - A5 - E5 -',
  'F5 - A5 - C6 - A5 - F5 - - - A5 - C6 -',
  'G5 - B5 - D6 - B5 - G5 - - - D5 - G5 -',
  'C5 - E5 - G5 - E5 - C6 - - - B5 - G5 -',
  'A5 - - - E5 - A5 - C6 - - - B5 - A5 -',
  'F5 - A5 - C6 - D6 - C6 - A5 - F5 - A5 -',
  'G5 - - - B5 - - - D6 - - - G5 - - -',
];

const BOSS_LEAD = [
  'A4 - - C5 - - E5 - A5 - - - G5 - E5 -',
  'A4 - - C5 - - E5 - A5 - - - B5 - C6 -',
  'F4 - - A4 - - C5 - F5 - - - E5 - C5 -',
  'E4 - - G#4 - - B4 - E5 - - - D5 - B4 -',
  'A4 - - C5 - - E5 - A5 - - - G5 - E5 -',
  'G4 - - B4 - - D5 - G5 - - - F5 - D5 -',
  'F4 - - A4 - - C5 - F5 - - - E5 - C5 -',
  'E4 - - G#4 - - B4 - E5 - - - B4 - G#4 -',
];

const DARK_LEAD = [
  'A3 - - - A3 - C4 - B3 - - - A3 - G#3 -',
  'A3 - - - F3 - - - E3 - - - D#3 - - -',
];

const CLEAR_LEAD = [
  'C5 - E5 - G5 - C6 - - - G5 - E5 - - -',
  'F5 - A5 - C6 - A5 - F5 - - - A5 - - -',
  'G5 - B5 - D6 - B5 - G5 - - - D6 - - -',
  'C6 - - - G5 - E5 - C5 - - - - - - -',
];

const TRACKS: Record<TrackName, TrackDef> = {
  title: {
    bpm: 138,
    bars: 8,
    chords: [
      { root: 'C3', quality: 'maj' }, { root: 'A2', quality: 'min' },
      { root: 'F2', quality: 'maj' }, { root: 'G2', quality: 'maj' },
      { root: 'C3', quality: 'maj' }, { root: 'A2', quality: 'min' },
      { root: 'F2', quality: 'maj' }, { root: 'G2', quality: 'maj' },
    ],
    lead: TITLE_LEAD,
    drums: 'K.H.S.H.K.H.S.H.',
    voice: 'both',
    double: true,
  },
  game: {
    bpm: 152,
    bars: 8,
    chords: [
      { root: 'D3', quality: 'maj' }, { root: 'A2', quality: 'maj' },
      { root: 'B2', quality: 'min' }, { root: 'G2', quality: 'maj' },
      { root: 'D3', quality: 'maj' }, { root: 'A2', quality: 'maj' },
      { root: 'G2', quality: 'maj' }, { root: 'A2', quality: 'maj' },
    ],
    lead: GAME_LEAD,
    drums: 'K.H.S.H.K.HKS.H.',
    voice: 'fm',
    double: true,
  },
  boss: {
    bpm: 168,
    bars: 8,
    chords: [
      { root: 'A2', quality: 'min' }, { root: 'A2', quality: 'min' },
      { root: 'F2', quality: 'maj' }, { root: 'E2', quality: 'maj' },
      { root: 'A2', quality: 'min' }, { root: 'G2', quality: 'maj' },
      { root: 'F2', quality: 'maj' }, { root: 'E2', quality: 'maj' },
    ],
    lead: BOSS_LEAD,
    drums: 'KHKHSHKHKHKHSHKK',
    voice: 'both',
    double: false,
  },
  dark: {
    bpm: 132,
    bars: 2,
    chords: [
      { root: 'A2', quality: 'min' }, { root: 'F2', quality: 'min' },
    ],
    lead: DARK_LEAD,
    drums: 'K.......S.......',
    voice: 'fm',
    double: false,
  },
  clear: {
    bpm: 150,
    bars: 4,
    chords: [
      { root: 'C3', quality: 'maj' }, { root: 'F2', quality: 'maj' },
      { root: 'G2', quality: 'maj' }, { root: 'C3', quality: 'maj' },
    ],
    lead: CLEAR_LEAD,
    drums: 'K.H.S.H.K.H.S.H.',
    voice: 'both',
    double: true,
  },
};

/* Precomputed note tables (done once). */
interface PreparedTrack {
  def: TrackDef;
  lead: string[];
  bass: (string | null)[];
  arp: (string | null)[];
  totalSteps: number;
  stepDur: number;
}

function makePrepared(def: TrackDef): PreparedTrack {
  const lead = tokens(def.lead);
  const totalSteps = def.bars * 16;
  const bass: (string | null)[] = [];
  const arp: (string | null)[] = [];

  const bassRhythm = ['R', '-', 'R', '-', 'F', '-', 'R', '-', 'O', '-', 'O', '-', 'F', '-', 'R', '-'];
  const arpShape = [0, 7, 12, 7, 4, 12, 7, 4, 0, 7, 12, 16, 12, 7, 4, 7];

  for (let bar = 0; bar < def.bars; bar++) {
    const chord = def.chords[bar % def.chords.length];
    const intervals = parseQuality(chord.quality);
    const rootMidi = noteToMidi(chord.root);
    for (let s = 0; s < 16; s++) {
      const slot = bassRhythm[s];
      if (slot === '-') {
        bass.push(null);
      } else if (slot === 'F') {
        bass.push(midiName(rootMidi + 7));
      } else if (slot === 'O') {
        bass.push(midiName(rootMidi + 12));
      } else {
        bass.push(midiName(rootMidi));
      }

      // Arpeggio: chord tones, quiet and sparkly.
      const degree = arpShape[s % arpShape.length];
      const chordTone = intervals[degree % intervals.length];
      const octave = degree >= 12 ? 24 : 12;
      arp.push(midiName(rootMidi + chordTone + octave));
    }
  }

  return {
    def,
    lead,
    bass,
    arp,
    totalSteps,
    stepDur: 60 / def.bpm / 4,
  };
}

function midiName(midi: number): string {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const name = names[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

const PREPARED: Record<TrackName, PreparedTrack> = {
  title: makePrepared(TRACKS.title),
  game: makePrepared(TRACKS.game),
  boss: makePrepared(TRACKS.boss),
  clear: makePrepared(TRACKS.clear),
  dark: makePrepared(TRACKS.dark),
};

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

const MASTER_LEVEL = 0.6;
const MUSIC_LEVEL = 0.5;
const SFX_LEVEL = 0.85;

const SFX_COOLDOWN: Record<SfxName, number> = {
  blow: 55, pop: 45, jump: 70, trap: 70, kill: 55, item: 60, fruit: 55,
  extend: 250, death: 300, clear: 300, hurry: 500, start: 600, coin: 90,
  boss: 120, bossHit: 90, oneUp: 300,
};

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private pulseWave: PeriodicWave | null = null;

  private currentTrack: TrackName | 'none' = 'none';
  private desiredTrack: TrackName | 'none' = 'none';
  private prepared: PreparedTrack | null = null;
  private step = 0;
  private nextTime = 0;
  private rate = 1;
  private stepDur = 0.1;

  private isMuted = false;
  private lastSfx = new Map<string, number>();
  private lastUpdate = 0;

  get ready(): boolean {
    return this.ctx !== null;
  }

  get muted(): boolean {
    return this.isMuted;
  }

  /* ---------------------------------------------------------------- */

  unlock(): void {
    if (!this.ctx) {
      const Ctor: typeof AudioContext | undefined =
        typeof window !== 'undefined'
          ? (window.AudioContext ||
              (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
          : undefined;
      if (!Ctor) return;

      let ctx: AudioContext;
      try {
        ctx = new Ctor();
      } catch {
        return;
      }
      this.ctx = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 5;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.24;

      const master = ctx.createGain();
      master.gain.value = this.isMuted ? 0 : MASTER_LEVEL;
      master.connect(compressor);
      compressor.connect(ctx.destination);
      this.master = master;

      const musicGain = ctx.createGain();
      musicGain.gain.value = 0;
      musicGain.connect(master);
      this.musicGain = musicGain;

      const sfxGain = ctx.createGain();
      sfxGain.gain.value = SFX_LEVEL;
      sfxGain.connect(master);
      this.sfxGain = sfxGain;

      this.noise = this.makeNoise(ctx);
      this.pulseWave = this.makePulse(ctx, 0.25);

      if (this.desiredTrack !== 'none') {
        this.startTrack(this.desiredTrack);
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  setMuted(mute: boolean): void {
    this.isMuted = mute;
    if (this.ctx && this.master) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setValueAtTime(Math.max(this.master.gain.value, 0.0001), t);
      this.master.gain.linearRampToValueAtTime(mute ? 0.0001 : MASTER_LEVEL, t + 0.08);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  /** 1 = normal tempo. 1.2 = faster, up to 2 = double speed. */
  setRate(rate: number): void {
    this.rate = Math.max(0.5, Math.min(2.5, rate));
  }

  music(track: TrackName | 'none'): void {
    this.desiredTrack = track;
    if (!this.ctx) return;
    if (track === this.currentTrack) return;
    if (track === 'none') {
      this.stopMusic(0.14);
      this.currentTrack = 'none';
      this.prepared = null;
      return;
    }
    this.startTrack(track);
  }

  /* ---------------------------------------------------------------- */

  private startTrack(track: TrackName): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const prepared = PREPARED[track];

    if (this.musicGain) {
      const old = this.musicGain;
      const now = ctx.currentTime;
      old.gain.cancelScheduledValues(now);
      old.gain.setValueAtTime(Math.max(old.gain.value, 0.0001), now);
      old.gain.linearRampToValueAtTime(0.0001, now + 0.09);
      window.setTimeout(() => {
        try { old.disconnect(); } catch { /* already gone */ }
      }, 500);
    }

    const bus = ctx.createGain();
    bus.gain.value = 0.0001;
    if (this.master) bus.connect(this.master);
    const now = ctx.currentTime;
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.linearRampToValueAtTime(MUSIC_LEVEL, now + 0.16);
    this.musicGain = bus;

    this.currentTrack = track;
    this.prepared = prepared;
    this.step = 0;
    this.nextTime = now + 0.1;
    this.lastUpdate = now;
  }

  private stopMusic(fade: number): void {
    if (!this.musicGain || !this.ctx) return;
    const bus = this.musicGain;
    const now = this.ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(Math.max(bus.gain.value, 0.0001), now);
    bus.gain.linearRampToValueAtTime(0.0001, now + fade);
    window.setTimeout(() => {
      try { bus.disconnect(); } catch { /* already gone */ }
    }, 600);
    this.musicGain = null;
  }

  update(): void {
    const ctx = this.ctx;
    const prep = this.prepared;
    if (!ctx || !prep || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const stepDur = prep.stepDur / this.rate;
    this.stepDur = stepDur;
    // If the tab slept, do not dump a burst of notes: pick the loop back up.
    if (this.nextTime < now - 0.4) {
      const behind = Math.ceil((now - this.nextTime) / stepDur);
      this.step = (this.step + behind) % prep.totalSteps;
      this.nextTime = now + 0.03;
    }
    if (now - this.lastUpdate > 2) this.lastUpdate = now;

    const horizon = now + 0.22;
    let guard = 0;
    while (this.nextTime < horizon && guard < 64) {
      this.scheduleStep(this.step, this.nextTime, prep);
      this.nextTime += stepDur;
      this.step = (this.step + 1) % prep.totalSteps;
      guard++;
    }
    this.lastUpdate = now;
  }

  /* ---------------------------------------------------------------- */
  /* Music sequencing                                                  */
  /* ---------------------------------------------------------------- */

  private scheduleStep(step: number, time: number, prep: PreparedTrack): void {
    const stepDur = this.stepDur;
    const beat = step % 16;
    const bar = Math.floor(step / 16) % prep.def.bars;

    const token = prep.lead[step];
    if (token && token !== '-' && token !== '_') {
      let length = 1;
      while (prep.lead[(step + length) % prep.lead.length] === '_' && length < 16) length++;
      const dur = Math.max(0.055, length * stepDur * 0.94);
      const freq = hz(token);

      if (prep.def.voice === 'fm' || prep.def.voice === 'both') {
        this.fmLead(freq, time, dur, 0.155, prep.def.voice === 'both' ? 0.6 : 1);
      }
      if (prep.def.voice === 'pulse' || prep.def.voice === 'both') {
        this.pulseVoice(freq, time, dur, prep.def.voice === 'both' ? 0.05 : 0.12);
      }
      if (prep.def.double) {
        this.pulseVoice(freq * 0.5, time, dur, 0.045);
      }
    }

    // Bass: walking, octave-happy arcade line.
    const bassNote = prep.bass[step];
    if (bassNote && beat % 2 === 0) {
      this.bassVoice(hz(bassNote), time, stepDur * 1.7, 0.2);
    }

    // Sparkle arpeggio on the off-16ths, quiet enough to sit under the lead.
    const arpNote = prep.arp[step];
    if (arpNote && beat % 2 === 1) {
      this.arpVoice(hz(arpNote), time, stepDur * 0.7, 0.045);
    }

    // Drums.
    const drumChar = prep.def.drums[beat] || '.';
    if (drumChar === 'K') {
      this.kick(time, 0.5);
    } else if (drumChar === 'S') {
      this.snare(time, 0.22);
    } else if (drumChar === 'B') {
      this.kick(time, 0.5);
      this.snare(time, 0.12);
    }
    if (drumChar === 'K' || drumChar === 'S' || beat % 4 === 2) {
      this.hat(time, 0.06, false);
    } else if (beat % 2 === 1) {
      this.hat(time, 0.035, true);
    }

    // Fill at the end of every 4th bar.
    if (bar % 4 === 3 && beat >= 12) {
      if (beat === 12) this.snare(time, 0.14);
      if (beat === 14) this.snare(time, 0.18);
      if (beat === 15) this.snare(time, 0.24);
    }
  }

  /* ---------------------------------------------------------------- */
  /* Instruments                                                       */
  /* ---------------------------------------------------------------- */

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.35 + white * 0.65;
      data[i] = last;
    }
    return buffer;
  }

  private makePulse(ctx: AudioContext, duty: number): PeriodicWave {
    const harmonics = 32;
    const real = new Float32Array(harmonics);
    const imag = new Float32Array(harmonics);
    for (let n = 1; n < harmonics; n++) {
      imag[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
    }
    return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  }

  /** Two-operator FM lead with a bright attack and a soft body. */
  private fmLead(freq: number, time: number, dur: number, gain: number, scale = 1): void {
    const ctx = this.ctx;
    const bus = this.musicGain;
    if (!ctx || !bus) return;

    const carrier = ctx.createOscillator();
    const modulator = ctx.createOscillator();
    const modGain = ctx.createGain();
    const env = ctx.createGain();
    const tone = ctx.createBiquadFilter();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, time);
    // Gentle vibrato gives the lead a voice.
    const vibrato = ctx.createOscillator();
    const vibratoGain = ctx.createGain();
    vibrato.frequency.value = 5.4;
    vibratoGain.gain.value = freq * 0.0035;
    vibrato.connect(vibratoGain);
    vibratoGain.connect(carrier.frequency);

    modulator.type = 'sine';
    modulator.frequency.setValueAtTime(freq * 1.005, time);
    modGain.gain.setValueAtTime(freq * 1.9, time);
    modGain.gain.exponentialRampToValueAtTime(Math.max(freq * 0.22, 1), time + 0.12);
    modulator.connect(modGain);
    modGain.connect(carrier.frequency);

    tone.type = 'lowpass';
    tone.frequency.setValueAtTime(Math.min(9200, freq * 9), time);
    tone.Q.value = 0.6;

    // Every envelope event must come in time order. Short notes at double
    // tempo used to run the decay past the release, which made the note drop
    // out and then jump back to full level.
    const peak = Math.max(gain * scale, 0.0002);
    const atk = Math.min(0.008, dur * 0.25);
    const dec = atk + Math.min(0.08, dur * 0.5);
    const hold = Math.max(dec + 0.001, dur * 0.7);
    const rel = Math.max(hold + 0.01, dur + 0.035);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.exponentialRampToValueAtTime(peak, time + atk);
    env.gain.exponentialRampToValueAtTime(Math.max(peak * 0.72, 0.0002), time + dec);
    env.gain.setValueAtTime(Math.max(peak * 0.72, 0.0002), time + hold);
    env.gain.exponentialRampToValueAtTime(0.0001, time + rel);

    carrier.connect(tone);
    tone.connect(env);
    env.connect(bus);

    carrier.start(time);
    modulator.start(time);
    vibrato.start(time);
    const end = time + rel + 0.03;
    carrier.stop(end);
    modulator.stop(end);
    vibrato.stop(end);
  }

  private pulseVoice(freq: number, time: number, dur: number, gain: number): void {
    const ctx = this.ctx;
    const bus = this.musicGain;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    if (this.pulseWave) osc.setPeriodicWave(this.pulseWave);
    else osc.type = 'square';
    const env = ctx.createGain();
    osc.frequency.setValueAtTime(freq, time);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.exponentialRampToValueAtTime(Math.max(gain, 0.0002), time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.05, dur * 0.9));
    osc.connect(env);
    env.connect(bus);
    osc.start(time);
    osc.stop(time + dur + 0.05);
  }

  private bassVoice(freq: number, time: number, dur: number, gain: number): void {
    const ctx = this.ctx;
    const bus = this.musicGain;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(freq / 2, time);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1500, time);
    filter.frequency.exponentialRampToValueAtTime(420, time + dur);
    filter.Q.value = 3;
    const env = ctx.createGain();
    osc.frequency.setValueAtTime(freq, time);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.exponentialRampToValueAtTime(Math.max(gain, 0.0002), time + 0.008);
    env.gain.exponentialRampToValueAtTime(Math.max(gain * 0.55, 0.0002), time + dur * 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(env);
    env.connect(bus);
    osc.start(time);
    sub.start(time);
    osc.stop(time + dur + 0.02);
    sub.stop(time + dur + 0.02);
  }

  private arpVoice(freq: number, time: number, dur: number, gain: number): void {
    const ctx = this.ctx;
    const bus = this.musicGain;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.exponentialRampToValueAtTime(Math.max(gain, 0.0002), time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(env);
    env.connect(bus);
    osc.start(time);
    osc.stop(time + dur + 0.01);
  }

  private kick(time: number, gain: number): void {
    const ctx = this.ctx;
    const bus = this.musicGain;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.11);
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
    osc.connect(env);
    env.connect(bus);
    osc.start(time);
    osc.stop(time + 0.16);
  }

  private snare(time: number, gain: number): void {
    const ctx = this.ctx;
    const bus = this.musicGain;
    if (!ctx || !bus || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 1;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(1900, time);
    band.Q.value = 0.9;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);
    src.connect(band);
    band.connect(env);
    env.connect(bus);
    src.start(time, 0.1, 0.16);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, time);
    osc.frequency.exponentialRampToValueAtTime(110, time + 0.06);
    const oenv = ctx.createGain();
    oenv.gain.setValueAtTime(gain * 0.45, time);
    oenv.gain.exponentialRampToValueAtTime(0.0001, time + 0.07);
    osc.connect(oenv);
    oenv.connect(bus);
    osc.start(time);
    osc.stop(time + 0.09);
  }

  private hat(time: number, gain: number, short: boolean): void {
    const ctx = this.ctx;
    const bus = this.musicGain;
    if (!ctx || !bus || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7200;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + (short ? 0.028 : 0.06));
    src.connect(hp);
    hp.connect(env);
    env.connect(bus);
    src.start(time, 0.3, short ? 0.04 : 0.08);
  }

  /* ---------------------------------------------------------------- */
  /* Sound effects                                                     */
  /* ---------------------------------------------------------------- */

  private canPlay(name: SfxName): boolean {
    const ctx = this.ctx;
    if (!ctx) return false;
    const last = this.lastSfx.get(name) ?? -1;
    if (ctx.currentTime - last < SFX_COOLDOWN[name] / 1000) return false;
    this.lastSfx.set(name, ctx.currentTime);
    return true;
  }

  sfx(name: SfxName): void {
    const ctx = this.ctx;
    const bus = this.sfxGain;
    if (!ctx || !bus || ctx.state !== 'running') return;
    if (!this.canPlay(name)) return;
    const t = ctx.currentTime + 0.002;

    switch (name) {
      case 'blow':
        // a clear puff of air, then the little rising "bloop"
        this.noiseSweep(t, 0.14, 700, 2600, 0.14, bus);
        this.blip(t + 0.01, 180, 420, 0.13, 0.2, 'sine', bus);
        this.blip(t + 0.05, 300, 700, 0.09, 0.1, 'triangle', bus);
        break;

      case 'pop':
        this.blip(t, 1250, 190, 0.09, 0.2, 'sine', bus);
        this.noiseSweep(t, 0.075, 3500, 900, 0.16, bus);
        this.blip(t + 0.01, 620, 480, 0.05, 0.07, 'triangle', bus);
        break;

      case 'jump':
        this.blip(t, 320, 780, 0.1, 0.14, 'square', bus);
        break;

      case 'trap':
        this.warble(t, 360, 720, 0.2, 0.14, bus);
        this.blip(t, 520, 880, 0.18, 0.07, 'triangle', bus);
        break;

      case 'kill':
        this.blip(t, 1100, 90, 0.26, 0.19, 'sawtooth', bus);
        this.noiseSweep(t, 0.16, 2600, 400, 0.13, bus);
        this.blip(t + 0.08, 700, 160, 0.16, 0.09, 'square', bus);
        break;

      case 'item': {
        const notes = [1047, 1319, 1568, 2093];
        notes.forEach((f, i) => this.blip(t + i * 0.045, f, f * 1.02, 0.09, 0.12, 'triangle', bus));
        break;
      }

      case 'fruit': {
        const notes = [1319, 1760];
        notes.forEach((f, i) => this.blip(t + i * 0.06, f, f, 0.1, 0.1, 'triangle', bus));
        break;
      }

      case 'extend': {
        const notes = [523, 659, 784, 1047, 1319, 1568, 2093];
        notes.forEach((f, i) => {
          this.blip(t + i * 0.055, f, f, i === notes.length - 1 ? 0.3 : 0.1, 0.14, 'square', bus);
        });
        this.noiseSweep(t, 0.25, 5000, 9000, 0.04, bus);
        break;
      }

      case 'death':
        this.blip(t, 900, 130, 0.75, 0.18, 'square', bus);
        this.blip(t + 0.08, 700, 100, 0.6, 0.08, 'sawtooth', bus);
        this.noiseSweep(t, 0.3, 1800, 200, 0.06, bus);
        break;

      case 'clear': {
        const notes = [1047, 1319, 1568, 2093, 1568, 2093];
        notes.forEach((f, i) => this.blip(t + i * 0.07, f, f, 0.14, 0.12, 'square', bus));
        break;
      }

      case 'hurry':
        for (let i = 0; i < 3; i++) {
          this.blip(t + i * 0.16, 932, 932, 0.09, 0.15, 'square', bus);
          this.blip(t + i * 0.16 + 0.075, 622, 622, 0.07, 0.12, 'square', bus);
        }
        break;

      case 'start': {
        const notes = [523, 659, 784, 1047];
        notes.forEach((f, i) => this.blip(t + i * 0.07, f, f, 0.12, 0.14, 'square', bus));
        this.blip(t + 0.28, 1319, 1319, 0.42, 0.12, 'triangle', bus);
        this.blip(t + 0.28, 659, 659, 0.42, 0.08, 'square', bus);
        break;
      }

      case 'coin':
        this.blip(t, 988, 988, 0.07, 0.14, 'square', bus);
        this.blip(t + 0.07, 1319, 1319, 0.22, 0.13, 'square', bus);
        break;

      case 'boss':
        this.blip(t, 110, 42, 0.35, 0.22, 'sawtooth', bus);
        this.blip(t + 0.02, 82, 38, 0.3, 0.16, 'square', bus);
        this.noiseSweep(t, 0.18, 500, 120, 0.1, bus);
        break;

      case 'bossHit':
        this.blip(t, 220, 48, 0.22, 0.24, 'square', bus);
        this.noiseSweep(t, 0.14, 2200, 300, 0.18, bus);
        this.blip(t + 0.01, 90, 40, 0.2, 0.18, 'sine', bus);
        break;

      case 'oneUp': {
        const notes = [1319, 1568, 2093, 2637];
        notes.forEach((f, i) => this.blip(t + i * 0.075, f, f, 0.11, 0.11, 'triangle', bus));
        break;
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* SFX primitives                                                    */
  /* ---------------------------------------------------------------- */

  private blip(
    time: number,
    f0: number,
    f1: number,
    dur: number,
    gain: number,
    type: OscillatorType,
    dest: AudioNode,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(f0, 20), time);
    if (f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), time + dur);
    }
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.exponentialRampToValueAtTime(Math.max(gain, 0.0002), time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.02);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(9000, time);
    filter.frequency.exponentialRampToValueAtTime(2600, time + dur);
    osc.connect(filter);
    filter.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.05);
  }

  private warble(time: number, f0: number, f1: number, dur: number, gain: number, dest: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(f0, time);
    osc.frequency.exponentialRampToValueAtTime(f1, time + dur);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(26, time);
    lfo.frequency.linearRampToValueAtTime(42, time + dur);
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 70;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.exponentialRampToValueAtTime(gain, time + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(env);
    env.connect(dest);
    osc.start(time);
    lfo.start(time);
    osc.stop(time + dur + 0.02);
    lfo.stop(time + dur + 0.02);
  }

  private noiseSweep(
    time: number,
    dur: number,
    f0: number,
    f1: number,
    gain: number,
    dest: AudioNode,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(f0, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(f1, 60), time + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(Math.max(gain, 0.0002), time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(env);
    env.connect(dest);
    src.start(time, Math.random() * 0.5, dur + 0.03);
  }
}
