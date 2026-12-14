import {
  loadMusicEnabled,
  loadMusicVolume,
  loadSfxVolume,
  loadSoundMuted,
  saveMusicEnabled,
  saveMusicVolume,
  saveSfxVolume,
  saveSoundMuted,
  saveSoundVolume,
} from './sessionStorage';

export type SoundCue =
  | 'gameStart'
  | 'yourTurn'
  | 'passStart'
  | 'diceRoll'
  | 'diceLand'
  | 'buy'
  | 'setComplete'
  | 'cashGain'
  | 'cashLoss'
  | 'rent'
  | 'rentPay'
  | 'rentReceive'
  | 'taxPay'
  | 'moneyReceive'
  | 'moneyDeduct'
  | 'tradePropose'
  | 'tradeAccept'
  | 'tradeReject'
  | 'auctionBid'
  | 'auctionWin'
  | 'houseBuild'
  | 'hotelBuild'
  | 'buildingSell'
  | 'mortgage'
  | 'unmortgage'
  | 'surpriseCard'
  | 'treasuryCard'
  | 'vacation'
  | 'jailEnter'
  | 'jailBail'
  | 'jailExit'
  | 'debtEnter'
  | 'bankrupt'
  | 'victory'
  | 'error'
  | 'playerJoin'
  | 'playerLeave'
  | 'chatMessage';

export interface AudioStateSnapshot {
  muted: boolean;
  volume: number;
  sfxVolume: number;
  musicVolume: number;
  musicEnabled: boolean;
}

type SoundListener = (state: AudioStateSnapshot) => void;

const MIN_CUE_INTERVAL_MS = 85;

// Soft, warm ambient strategy chord progression (Cmaj9 -> Am9 -> Fmaj7 -> G6)
const AMBIENT_CHORDS: readonly (readonly number[])[] = [
  [130.81, 196.0, 246.94, 293.66],
  [110.0, 164.81, 220.0, 246.94],
  [87.31, 130.81, 174.61, 220.0],
  [98.0, 146.83, 196.0, 246.94],
];

/**
 * Lightweight, zero-dependency Web Audio engine with distinct, clean SFX per game event
 * and independent Ambient Music controls.
 * - Soft attack envelopes prevent clicks/pops on mobile & wired speakers.
 * - Reuses a single tiny noise buffer for crisp percussive dice & lock textures (zero lag).
 * - Automatically pauses background music when tab is hidden.
 */
class SoundService {
  private ctx: AudioContext | null = null;
  private musicGainNode: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private musicTimerId: number | null = null;
  private chordIndex = 0;

  private muted: boolean = loadSoundMuted();
  private sfxVolume: number = loadSfxVolume();
  private musicVolume: number = loadMusicVolume();
  private musicEnabled: boolean = loadMusicEnabled();

  private lastPlayedAt = new Map<SoundCue, number>();
  private listeners = new Set<SoundListener>();
  private unlockBound = false;
  private visibilityBound = false;

  constructor() {
    this.bindAutoplayUnlock();
    this.bindVisibilityPause();
  }

  getState(): AudioStateSnapshot {
    return {
      muted: this.muted,
      volume: this.sfxVolume,
      sfxVolume: this.sfxVolume,
      musicVolume: this.musicVolume,
      musicEnabled: this.musicEnabled,
    };
  }

  subscribe(listener: SoundListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  isMuted(): boolean {
    return this.muted;
  }

  getVolume(): number {
    return this.sfxVolume;
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  setVolume(nextVolume: number): number {
    return this.setSfxVolume(nextVolume);
  }

  setSfxVolume(nextVolume: number): number {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(nextVolume) ? nextVolume : 0.8));
    this.sfxVolume = clamped;
    if (clamped > 0 && this.muted) {
      this.muted = false;
      saveSoundMuted(false);
    }
    saveSfxVolume(clamped);
    saveSoundVolume(clamped);
    this.syncMusicLoop();
    this.notify();
    return this.sfxVolume;
  }

  setMusicVolume(nextVolume: number): number {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(nextVolume) ? nextVolume : 0.35));
    this.musicVolume = clamped;
    if (clamped > 0 && !this.musicEnabled) {
      this.musicEnabled = true;
      saveMusicEnabled(true);
    }
    if (clamped > 0 && this.muted) {
      this.muted = false;
      saveSoundMuted(false);
    }
    saveMusicVolume(clamped);
    this.updateMusicGainLive();
    this.syncMusicLoop();
    this.notify();
    return this.musicVolume;
  }

  setMusicEnabled(enabled: boolean): boolean {
    this.musicEnabled = enabled;
    if (enabled && this.muted) {
      this.muted = false;
      saveSoundMuted(false);
    }
    saveMusicEnabled(enabled);
    if (enabled) {
      this.unlock();
    }
    this.syncMusicLoop();
    this.notify();
    return this.musicEnabled;
  }

  toggleMusic(): boolean {
    return this.setMusicEnabled(!this.musicEnabled);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    saveSoundMuted(this.muted);
    this.updateMusicGainLive();
    this.syncMusicLoop();
    this.notify();
    return this.muted;
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    try {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume();
      }
      this.syncMusicLoop();
    } catch {
      // Ignore blocked resume before gesture
    }
  }

  play(cue: SoundCue): void {
    if (this.muted || this.sfxVolume <= 0.005 || typeof window === 'undefined') return;

    const nowMs = Date.now();
    const prev = this.lastPlayedAt.get(cue) ?? 0;
    if (nowMs - prev < MIN_CUE_INTERVAL_MS) return;
    this.lastPlayedAt.set(cue, nowMs);

    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      switch (cue) {
        // ---- Match & Turn Flow ----
        case 'gameStart':
          // Crisp upbeat 4-note welcome chime (C5 -> E5 -> G5 -> C6)
          this.tone(523.25, 0.11, 'triangle', 0.12, 0);
          this.tone(659.25, 0.11, 'triangle', 0.12, 0.085);
          this.tone(783.99, 0.12, 'triangle', 0.13, 0.17);
          this.tone(1046.5, 0.28, 'sine', 0.14, 0.26);
          break;

        case 'yourTurn':
          // Gentle double bell nudge
          this.tone(587.33, 0.07, 'sine', 0.075, 0);
          this.tone(880.0, 0.12, 'sine', 0.08, 0.07);
          break;

        case 'passStart':
          // Bright salary-collected lift (G5 -> C6)
          this.tone(783.99, 0.08, 'sine', 0.11, 0);
          this.tone(1046.5, 0.16, 'sine', 0.12, 0.075);
          break;

        // ---- Dice ----
        case 'diceRoll':
          // Soft wooden dice tumble (filtered taps + subtle pitch bounce)
          this.noiseClick(0.032, 1600, 0.09, 0);
          this.tone(260, 0.035, 'triangle', 0.055, 0);
          this.noiseClick(0.03, 2100, 0.085, 0.065);
          this.tone(330, 0.035, 'triangle', 0.055, 0.065);
          this.noiseClick(0.032, 1850, 0.09, 0.135);
          this.tone(295, 0.04, 'triangle', 0.055, 0.135);
          this.noiseClick(0.028, 2300, 0.075, 0.20);
          break;

        case 'diceLand':
          // Clean settle thud on board
          this.noiseClick(0.03, 950, 0.08, 0);
          this.glide(210, 145, 0.075, 'sine', 0.09, 0);
          break;

        // ---- Property, Full-Set Glow & Buildings ----
        case 'buy':
          // Crisp stamp + confident 2-note chord (C5 -> G5)
          this.noiseClick(0.025, 1300, 0.06, 0);
          this.tone(523.25, 0.09, 'triangle', 0.12, 0.01);
          this.tone(783.99, 0.17, 'sine', 0.13, 0.085);
          break;

        case 'setComplete':
          // Celebratory shimmering chord sweep when a full color set unlocks & glows
          this.tone(523.25, 0.09, 'triangle', 0.115, 0);
          this.tone(659.25, 0.09, 'triangle', 0.115, 0.055);
          this.tone(783.99, 0.10, 'triangle', 0.12, 0.11);
          this.tone(1046.5, 0.14, 'sine', 0.13, 0.165);
          this.tone(1318.51, 0.24, 'sine', 0.125, 0.22);
          this.tone(1567.98, 0.30, 'sine', 0.10, 0.275);
          break;

        case 'houseBuild':
          // Light wood tap + upward construction pop
          this.noiseClick(0.025, 1100, 0.07, 0);
          this.tone(440.0, 0.065, 'triangle', 0.10, 0.01);
          this.tone(659.25, 0.12, 'triangle', 0.11, 0.075);
          break;

        case 'hotelBuild':
          // Grand 3-step upgrade chord
          this.noiseClick(0.025, 1200, 0.065, 0);
          this.tone(440.0, 0.075, 'triangle', 0.11, 0);
          this.tone(554.37, 0.075, 'triangle', 0.11, 0.075);
          this.tone(659.25, 0.09, 'triangle', 0.12, 0.15);
          this.tone(880.0, 0.22, 'sine', 0.13, 0.225);
          break;

        case 'buildingSell':
          // Soft downward deconstruct tap
          this.tone(523.25, 0.065, 'triangle', 0.09, 0);
          this.tone(392.0, 0.11, 'triangle', 0.09, 0.065);
          break;

        // ---- Floating Cash Delta (+$200 / -$200), Rent & Tax ----
        case 'cashGain':
          // Crisp, airy coin-up pop synced with floating +$ pill
          this.tone(880.0, 0.06, 'sine', 0.095, 0);
          this.tone(1174.66, 0.11, 'sine', 0.105, 0.05);
          break;

        case 'cashLoss':
          // Smooth, subtle downward tick synced with floating -$ pill
          this.tone(440.0, 0.065, 'triangle', 0.09, 0);
          this.tone(329.63, 0.11, 'triangle', 0.09, 0.055);
          break;

        case 'rentReceive':
          // Bright crisp cash-in coin sparkle (A5 -> E6)
          this.tone(880.0, 0.08, 'sine', 0.11, 0);
          this.tone(1318.51, 0.18, 'sine', 0.12, 0.07);
          break;

        case 'rentPay':
        case 'rent':
          // Polite soft downward coin-out (D4 -> A3)
          this.tone(293.66, 0.09, 'triangle', 0.10, 0);
          this.tone(220.0, 0.16, 'sine', 0.10, 0.085);
          break;

        case 'taxPay':
          // Crisp official downward double-note (E4 -> C4)
          this.tone(329.63, 0.08, 'triangle', 0.095, 0);
          this.tone(261.63, 0.14, 'triangle', 0.095, 0.09);
          break;

        case 'moneyReceive':
          // Quick positive coin chime
          this.tone(659.25, 0.075, 'sine', 0.105, 0);
          this.tone(987.77, 0.14, 'sine', 0.11, 0.065);
          break;

        case 'moneyDeduct':
          // Soft muted expense step
          this.tone(349.23, 0.075, 'sine', 0.09, 0);
          this.tone(261.63, 0.12, 'sine', 0.09, 0.07);
          break;

        // ---- Special Board Tiles ----
        case 'surpriseCard':
          // Playful rising sparkle arpeggio (B4 -> E5 -> G#5 -> B5)
          this.tone(493.88, 0.06, 'sine', 0.095, 0);
          this.tone(659.25, 0.065, 'sine', 0.10, 0.055);
          this.tone(830.61, 0.075, 'sine', 0.105, 0.11);
          this.tone(987.77, 0.16, 'sine', 0.105, 0.17);
          break;

        case 'treasuryCard':
          // Warm golden chest open triad
          this.tone(440.0, 0.09, 'triangle', 0.10, 0);
          this.tone(554.37, 0.09, 'triangle', 0.10, 0.07);
          this.tone(659.25, 0.18, 'sine', 0.11, 0.14);
          break;

        case 'vacation':
          // Light, breezy relaxing major-7 shimmer (C5 -> E5 -> B5 -> G5)
          this.tone(523.25, 0.14, 'sine', 0.095, 0);
          this.tone(659.25, 0.15, 'sine', 0.095, 0.085);
          this.tone(987.77, 0.17, 'sine', 0.09, 0.17);
          this.tone(783.99, 0.24, 'sine', 0.095, 0.255);
          break;

        // ---- Jail & Bail ----
        case 'jailEnter':
          // Distinct dull metallic cell-door shut (no harsh buzz)
          this.noiseClick(0.055, 780, 0.11, 0);
          this.tone(185.0, 0.16, 'triangle', 0.11, 0);
          this.tone(130.81, 0.26, 'triangle', 0.12, 0.11);
          this.noiseClick(0.04, 620, 0.09, 0.12);
          break;

        case 'jailBail':
        case 'jailExit':
          // Clean unlock click + bright upward freedom lift
          this.noiseClick(0.025, 2200, 0.07, 0);
          this.tone(392.0, 0.075, 'sine', 0.10, 0.02);
          this.tone(493.88, 0.08, 'sine', 0.105, 0.09);
          this.tone(587.33, 0.17, 'sine', 0.115, 0.165);
          break;

        // ---- Mortgage, Debt & Bankruptcy ----
        case 'mortgage':
          // Muted low lock-down cadence (A4 -> F4 -> D4)
          this.noiseClick(0.022, 900, 0.055, 0);
          this.tone(440.0, 0.075, 'sine', 0.09, 0);
          this.tone(349.23, 0.085, 'sine', 0.09, 0.075);
          this.tone(293.66, 0.15, 'triangle', 0.09, 0.15);
          break;

        case 'unmortgage':
          // Clean upward restore cadence (D4 -> F4 -> A4)
          this.tone(293.66, 0.07, 'sine', 0.09, 0);
          this.tone(349.23, 0.08, 'sine', 0.095, 0.07);
          this.tone(440.0, 0.15, 'sine', 0.105, 0.14);
          break;

        case 'debtEnter':
          // Clear gentle double warning pulse (Bb3 -> A3)
          this.tone(233.08, 0.11, 'triangle', 0.11, 0);
          this.tone(220.0, 0.18, 'triangle', 0.115, 0.14);
          break;

        case 'bankrupt':
          // Clear, somber 4-step defeat cadence (D4 -> C4 -> A3 -> F3)
          this.tone(293.66, 0.13, 'triangle', 0.11, 0);
          this.tone(261.63, 0.13, 'triangle', 0.11, 0.13);
          this.tone(220.0, 0.15, 'triangle', 0.11, 0.26);
          this.glide(185.0, 146.83, 0.34, 'triangle', 0.115, 0.40);
          break;

        // ---- Trades & Auctions ----
        case 'tradePropose':
          // Friendly inviting ping
          this.tone(493.88, 0.07, 'sine', 0.09, 0);
          this.tone(659.25, 0.12, 'sine', 0.095, 0.065);
          break;

        case 'tradeAccept':
          // Happy crisp handshake confirmation (C5 -> E5 -> G5 -> C6)
          this.tone(523.25, 0.07, 'sine', 0.11, 0);
          this.tone(659.25, 0.075, 'sine', 0.11, 0.065);
          this.tone(783.99, 0.085, 'sine', 0.115, 0.13);
          this.tone(1046.5, 0.19, 'sine', 0.12, 0.195);
          break;

        case 'tradeReject':
          // Crisp, clearly audible descending decline on both phone & desktop speakers
          this.noiseClick(0.022, 1150, 0.065, 0);
          this.tone(415.3, 0.085, 'triangle', 0.14, 0);
          this.tone(311.13, 0.10, 'triangle', 0.14, 0.08);
          this.glide(261.63, 215.0, 0.19, 'triangle', 0.135, 0.165);
          break;

        case 'auctionBid':
          // Quick crisp gavel tick
          this.noiseClick(0.018, 2000, 0.055, 0);
          this.tone(659.25, 0.065, 'sine', 0.095, 0);
          break;

        case 'auctionWin':
          // Gavel double-tap + winning triad
          this.noiseClick(0.024, 1500, 0.075, 0);
          this.noiseClick(0.024, 1500, 0.075, 0.075);
          this.tone(523.25, 0.08, 'triangle', 0.11, 0.09);
          this.tone(659.25, 0.09, 'triangle', 0.115, 0.165);
          this.tone(783.99, 0.20, 'sine', 0.12, 0.24);
          break;

        // ---- Victory, Room & Error ----
        case 'victory':
          // Celebratory warm fanfare
          this.tone(523.25, 0.10, 'triangle', 0.12, 0);
          this.tone(659.25, 0.10, 'triangle', 0.12, 0.095);
          this.tone(783.99, 0.11, 'triangle', 0.13, 0.19);
          this.tone(1046.5, 0.32, 'sine', 0.14, 0.295);
          this.tone(1318.51, 0.34, 'sine', 0.10, 0.32);
          break;

        case 'error':
          // Soft low muted bonk
          this.glide(190, 145, 0.12, 'sine', 0.095, 0);
          break;

        case 'playerJoin':
          // Light pop-in
          this.tone(523.25, 0.055, 'sine', 0.075, 0);
          this.tone(659.25, 0.085, 'sine', 0.08, 0.055);
          break;

        case 'playerLeave':
          // Light pop-out
          this.tone(440.0, 0.06, 'sine', 0.07, 0);
          this.tone(329.63, 0.095, 'sine', 0.07, 0.06);
          break;

        case 'chatMessage':
          // Crisp pleasant chat notification ping (G5 -> C6)
          this.tone(783.99, 0.065, 'sine', 0.12, 0);
          this.tone(1046.5, 0.12, 'sine', 0.13, 0.065);
          break;
      }
    } catch {
      // Never crash gameplay on audio failures
    }
  }

  private bindAutoplayUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const handler = () => {
      this.unlock();
      window.removeEventListener('pointerdown', handler);
      window.removeEventListener('keydown', handler);
      window.removeEventListener('touchstart', handler);
    };
    window.addEventListener('pointerdown', handler, { passive: true });
    window.addEventListener('keydown', handler, { passive: true });
    window.addEventListener('touchstart', handler, { passive: true });
  }

  private bindVisibilityPause(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stopMusicLoop();
      } else {
        this.syncMusicLoop();
      }
    });
  }

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer) {
      const sampleRate = ctx.sampleRate;
      const length = Math.max(1, Math.floor(sampleRate * 0.12));
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.noiseBuffer;
  }

  private ensureMusicBus(ctx: AudioContext): GainNode {
    if (!this.musicGainNode) {
      const bus = ctx.createGain();
      bus.gain.setValueAtTime(this.computeMusicGain(), ctx.currentTime);
      bus.connect(ctx.destination);
      this.musicGainNode = bus;
    }
    return this.musicGainNode;
  }

  private computeMusicGain(): number {
    if (this.muted || !this.musicEnabled || this.musicVolume <= 0.005) {
      return 0.0001;
    }
    return Math.max(0.0001, this.musicVolume * 0.055);
  }

  private updateMusicGainLive(): void {
    if (!this.ctx || !this.musicGainNode) return;
    const now = this.ctx.currentTime;
    this.musicGainNode.gain.cancelScheduledValues(now);
    this.musicGainNode.gain.setTargetAtTime(this.computeMusicGain(), now, 0.08);
  }

  private syncMusicLoop(): void {
    if (typeof window === 'undefined') return;
    const shouldPlay =
      !this.muted &&
      this.musicEnabled &&
      this.musicVolume > 0.005 &&
      (typeof document === 'undefined' || !document.hidden);

    if (!shouldPlay) {
      this.stopMusicLoop();
      return;
    }

    if (this.musicTimerId !== null) {
      this.updateMusicGainLive();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    this.ensureMusicBus(ctx);
    this.updateMusicGainLive();

    const triggerPadChord = () => {
      if (!this.ctx || this.muted || !this.musicEnabled || this.musicVolume <= 0.005) return;
      if (this.ctx.state === 'suspended') return;
      const bus = this.ensureMusicBus(this.ctx);
      const chord = AMBIENT_CHORDS[this.chordIndex % AMBIENT_CHORDS.length]!;
      this.chordIndex = (this.chordIndex + 1) % AMBIENT_CHORDS.length;
      const now = this.ctx.currentTime;

      for (const freq of chord) {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.22, now + 0.9);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 4.4);
        osc.connect(env);
        env.connect(bus);
        osc.start(now);
        osc.stop(now + 4.5);
      }
    };

    triggerPadChord();
    this.musicTimerId = window.setInterval(triggerPadChord, 4200);
  }

  private stopMusicLoop(): void {
    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
    this.updateMusicGainLive();
  }

  private notify(): void {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  /** Click-free musical tone with soft 5ms attack and smooth exponential decay. */
  private tone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    baseVolume: number,
    delaySec: number,
  ): void {
    if (!this.ctx) return;
    const gainLevel = Math.max(0.0001, baseVolume * this.sfxVolume);
    const start = this.ctx.currentTime + delaySec;
    const attackEnd = start + Math.min(0.006, durationSec * 0.2);
    const stopAt = start + durationSec;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainLevel, attackEnd);
    gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(start);
    osc.stop(stopAt + 0.01);
  }

  /** Smooth pitch-glide tone (used for settle thuds, errors & bankruptcy). */
  private glide(
    startFreq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    baseVolume: number,
    delaySec: number,
  ): void {
    if (!this.ctx) return;
    const gainLevel = Math.max(0.0001, baseVolume * this.sfxVolume);
    const start = this.ctx.currentTime + delaySec;
    const attackEnd = start + Math.min(0.006, durationSec * 0.2);
    const stopAt = start + durationSec;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), stopAt);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainLevel, attackEnd);
    gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(start);
    osc.stop(stopAt + 0.01);
  }

  /** Short bandpass-filtered noise burst for realistic dice taps, stamps & lock clicks. */
  private noiseClick(
    durationSec: number,
    centerFreq: number,
    baseVolume: number,
    delaySec: number,
  ): void {
    if (!this.ctx) return;
    const gainLevel = Math.max(0.0001, baseVolume * this.sfxVolume);
    const start = this.ctx.currentTime + delaySec;
    const stopAt = start + durationSec;

    const src = this.ctx.createBufferSource();
    src.buffer = this.ensureNoiseBuffer(this.ctx);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, start);
    filter.Q.setValueAtTime(2.2, start);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainLevel, start + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(start);
    src.stop(stopAt + 0.01);
  }
}

export const soundService = new SoundService();
