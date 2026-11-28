import { Injectable, inject } from '@angular/core';
import { AppPreferencesService } from './app-preferences.service';

type RevealTier = 'default' | 'silver' | 'gold';

/**
 * Lightweight procedural SFX (loot + gamification).
 * Uses Web Audio API so no asset files are required.
 * Respects Settings → Sound effects via {@link AppPreferencesService}.
 */
@Injectable({ providedIn: 'root' })
export class LootAudioService {
  private readonly prefs = inject(AppPreferencesService);
  private ctx: AudioContext | null = null;
  private gestureUnlockBound = false;

  constructor() {
    // XP / level-up SFX fire after HTTP returns (outside the click stack).
    // Unlock AudioContext on the first real gesture so those tones can play.
    this.bindGestureUnlock();
  }

  /** Soft ascending blip when XP is awarded. */
  playXpGain(): void {
    if (!this.prefs.soundEffectsEnabled()) return;
    const ctx = this.context();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, start: 0, gain: 0.055 }, // C5
      { freq: 659.25, start: 0.05, gain: 0.045 }, // E5
    ];
    notes.forEach(({ freq, start, gain }) => {
      this.tone(ctx, {
        type: 'sine',
        freq,
        start: now + start,
        dur: 0.18,
        peak: gain,
        attack: 0.01,
      });
    });
  }

  /**
   * Rank-up fanfare — same Web Audio path as chest/XP.
   * Relies on {@link bindGestureUnlock} so async reward callbacks can still sound.
   */
  playLevelUp(): void {
    if (!this.prefs.soundEffectsEnabled()) return;
    const ctx = this.context();
    if (!ctx) return;

    // Resume may still be settling right after first gesture; ensure running before tones.
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => this.playLevelUp());
      return;
    }

    const now = ctx.currentTime;

    // Opening thud family matches chest open so rank-up is unmistakable vs XP blip.
    this.tone(ctx, {
      type: 'triangle',
      freq: 140,
      endFreq: 55,
      start: now,
      dur: 0.3,
      peak: 0.36,
      attack: 0.02,
      freqRamp: 'exp',
    });
    this.tone(ctx, {
      type: 'square',
      freq: 880,
      endFreq: 220,
      start: now + 0.08,
      dur: 0.16,
      peak: 0.08,
      attack: 0.01,
      freqRamp: 'exp',
    });
    this.tone(ctx, {
      type: 'triangle',
      freq: 523.25, // C5
      start: now + 0.12,
      dur: 0.5,
      peak: 0.3,
      attack: 0.008,
    });
    this.tone(ctx, {
      type: 'sine',
      freq: 659.25, // E5
      start: now + 0.17,
      dur: 0.55,
      peak: 0.26,
      attack: 0.01,
    });
    this.tone(ctx, {
      type: 'sine',
      freq: 783.99, // G5
      start: now + 0.22,
      dur: 0.7,
      peak: 0.24,
      attack: 0.01,
    });
    const resolve = [392.0, 523.25, 659.25, 987.77]; // G4 C5 E5 B5
    resolve.forEach((freq, i) => {
      this.tone(ctx, {
        type: i === 3 ? 'triangle' : 'sine',
        freq,
        start: now + 0.32 + i * 0.035,
        dur: 0.9,
        peak: 0.22 - i * 0.015,
        attack: 0.015,
      });
    });
  }

  /** Impact tick when a campaign takes damage. */
  playBossHit(): void {
    if (!this.prefs.soundEffectsEnabled()) return;
    const ctx = this.context();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.tone(ctx, {
      type: 'triangle',
      freq: 160,
      endFreq: 70,
      start: now,
      dur: 0.2,
      peak: 0.14,
      attack: 0.008,
      freqRamp: 'exp',
    });
    this.tone(ctx, {
      type: 'square',
      freq: 420,
      endFreq: 180,
      start: now + 0.02,
      dur: 0.1,
      peak: 0.035,
      attack: 0.005,
      freqRamp: 'exp',
    });
  }

  /** Heavier slam + rising sting when a campaign is defeated. */
  playBossKill(): void {
    if (!this.prefs.soundEffectsEnabled()) return;
    const ctx = this.context();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.tone(ctx, {
      type: 'sawtooth',
      freq: 110,
      endFreq: 45,
      start: now,
      dur: 0.35,
      peak: 0.16,
      attack: 0.01,
      freqRamp: 'exp',
    });
    const rise = [329.63, 415.3, 523.25]; // E4 Ab4 C5
    rise.forEach((freq, i) => {
      this.tone(ctx, {
        type: 'triangle',
        freq,
        start: now + 0.12 + i * 0.08,
        dur: 0.38,
        peak: 0.08,
        attack: 0.02,
      });
    });
  }

  playChestOpen(): void {
    if (!this.prefs.soundEffectsEnabled()) return;
    const ctx = this.context();
    if (!ctx) return;

    const now = ctx.currentTime;

    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(140, now);
    thud.frequency.exponentialRampToValueAtTime(55, now + 0.22);
    thudGain.gain.setValueAtTime(0.0001, now);
    thudGain.gain.exponentialRampToValueAtTime(0.22, now + 0.02);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    thud.connect(thudGain);
    thudGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.3);

    const latch = ctx.createOscillator();
    const latchGain = ctx.createGain();
    latch.type = 'square';
    latch.frequency.setValueAtTime(880, now + 0.08);
    latch.frequency.exponentialRampToValueAtTime(220, now + 0.16);
    latchGain.gain.setValueAtTime(0.0001, now + 0.08);
    latchGain.gain.exponentialRampToValueAtTime(0.06, now + 0.09);
    latchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    latch.connect(latchGain);
    latchGain.connect(ctx.destination);
    latch.start(now + 0.08);
    latch.stop(now + 0.22);

    const creak = ctx.createOscillator();
    const creakGain = ctx.createGain();
    creak.type = 'sawtooth';
    creak.frequency.setValueAtTime(95, now + 0.12);
    creak.frequency.linearRampToValueAtTime(70, now + 0.55);
    creakGain.gain.setValueAtTime(0.0001, now + 0.12);
    creakGain.gain.exponentialRampToValueAtTime(0.04, now + 0.18);
    creakGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
    creak.connect(creakGain);
    creakGain.connect(ctx.destination);
    creak.start(now + 0.12);
    creak.stop(now + 0.62);
  }

  playReveal(tier: RevealTier = 'default'): void {
    if (!this.prefs.soundEffectsEnabled()) return;
    const ctx = this.context();
    if (!ctx) return;

    const now = ctx.currentTime;
    const base =
      tier === 'gold' ? 523.25 : tier === 'silver' ? 440 : 349.23;
    const peaks = tier === 'gold' ? [base, base * 1.25, base * 1.5] : [base, base * 1.2];

    peaks.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + i * 0.07;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(tier === 'gold' ? 0.12 : 0.08, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.4);
    });
  }

  /** Crystalline two-note "ting" for flipping a reveal card face-up. */
  playCardFlip(): void {
    if (!this.prefs.soundEffectsEnabled()) return;
    const ctx = this.context();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Bright bell-like pair (fifth interval) with a quick shimmer.
    const notes = [
      { freq: 987.77, start: 0, dur: 0.32, gain: 0.09 }, // B5
      { freq: 1479.98, start: 0.045, dur: 0.28, gain: 0.06 }, // F#6
    ];

    notes.forEach(({ freq, start, dur, gain }) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + start);
      g.gain.setValueAtTime(0.0001, now + start);
      g.gain.exponentialRampToValueAtTime(gain, now + start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    });
  }

  private tone(
    ctx: AudioContext,
    opts: {
      type: OscillatorType;
      freq: number;
      endFreq?: number;
      start: number;
      dur: number;
      peak: number;
      attack: number;
      freqRamp?: 'exp' | 'lin';
    }
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.freq, opts.start);
    if (opts.endFreq != null) {
      if (opts.freqRamp === 'lin') {
        osc.frequency.linearRampToValueAtTime(opts.endFreq, opts.start + opts.dur);
      } else {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(opts.endFreq, 0.01),
          opts.start + opts.dur
        );
      }
    }
    gain.gain.setValueAtTime(0.0001, opts.start);
    gain.gain.exponentialRampToValueAtTime(Math.max(opts.peak, 0.0001), opts.start + opts.attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, opts.start + opts.dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(opts.start);
    osc.stop(opts.start + opts.dur + 0.02);
  }

  private context(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;

    if (!this.ctx) {
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private bindGestureUnlock(): void {
    if (typeof window === 'undefined' || this.gestureUnlockBound) return;
    this.gestureUnlockBound = true;
    const unlock = () => {
      const ctx = this.context();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      // Browsers often keep the destination muted until a real start() runs inside a
      // user gesture — resume() alone is not enough for later async SFX (rank-up).
      try {
        const buf = ctx.createBuffer(1, 1, ctx.sampleRate);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
  }
}
