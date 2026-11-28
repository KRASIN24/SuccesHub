import { Component, Input, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslateService } from '../../../core/i18n/translate.service';
import { AppPreferencesService } from '../../../core/services/app-preferences.service';

interface ConfettiPiece {
  left: string;
  top: string;
  delay: string;
  duration: string;
  drift: string;
  fall: string;
  spin: string;
  color: string;
  width: string;
  height: string;
  radius: string;
}

/**
 * Full-screen rank-up celebration with pure CSS confetti (no canvas library).
 * SFX is triggered by {@link GamificationCelebrationService} on the same user gesture as XP.
 */
@Component({
  selector: 'app-level-up-overlay',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (visible()) {
      <div
        class="level-up"
        [class.level-up--motion]="motionOn()"
        (click)="dismiss()"
        role="dialog"
        [attr.aria-label]="title()"
      >
        <div class="level-up__veil" aria-hidden="true"></div>

        @if (pieces().length) {
          <div class="level-up__confetti" aria-hidden="true">
            @for (p of pieces(); track $index) {
              <span
                class="level-up__piece"
                [style.left]="p.left"
                [style.top]="p.top"
                [style.animation-delay]="p.delay"
                [style.animation-duration]="p.duration"
                [style.--drift]="p.drift"
                [style.--fall]="p.fall"
                [style.--spin]="p.spin"
                [style.background]="p.color"
                [style.width]="p.width"
                [style.height]="p.height"
                [style.border-radius]="p.radius"
              ></span>
            }
          </div>
        }

        <div class="level-up__burst" aria-hidden="true"></div>
        <div class="level-up__ring" aria-hidden="true"></div>

        <div class="level-up__card">
          <div class="level-up__hex" aria-hidden="true">
            <span class="level-up__rank">{{ level() }}</span>
          </div>
          <p class="level-up__eyebrow">{{ title() }}</p>
          <h2 class="level-up__title">{{ subtitle() }}</h2>
          <p class="level-up__hint">{{ dismissHint() }}</p>
        </div>
      </div>
    }
  `,
  styles: [
    `
      :host {
        /* Expand host so fixed descendants are not clipped by a 0×0 custom element. */
        position: fixed;
        inset: 0;
        left: var(--overlay-inline-offset, 0px);
        z-index: 1100;
        pointer-events: none;
      }

      .level-up {
        position: absolute;
        inset: 0;
        z-index: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        cursor: pointer;
        pointer-events: auto;
        /* Visible immediately — do not gate on fade (fill-mode:both can stall at 0). */
        opacity: 1;
      }

      .level-up--motion {
        /* forwards only — avoid fill-mode both holding opacity at 0 before start. */
        animation: level-up-fade 0.28s ease forwards;
      }

      .level-up__veil {
        position: absolute;
        inset: 0;
        z-index: 0;
        background:
          radial-gradient(
            ellipse 55% 45% at 50% 42%,
            color-mix(in srgb, var(--color-gold, #e8b33e) 18%, transparent),
            transparent 70%
          ),
          rgba(6, 6, 8, 0.72);
      }

      .level-up__confetti {
        position: absolute;
        inset: 0;
        /* Above veil (0) and burst/ring (1) so pieces are never painted under the dimmer. */
        z-index: 3;
        pointer-events: none;
        overflow: hidden;
      }

      .level-up__piece {
        position: absolute;
        opacity: 0;
        will-change: transform, opacity;
        animation-name: level-up-fall;
        animation-timing-function: linear;
        animation-fill-mode: both;
        /* Soft glow so pieces read on the dark veil. */
        box-shadow: 0 0 10px rgba(255, 240, 180, 0.75);
      }

      .level-up__burst {
        position: absolute;
        z-index: 1;
        width: min(420px, 70vw);
        height: min(420px, 70vw);
        border-radius: 50%;
        background: radial-gradient(
          circle,
          color-mix(in srgb, var(--color-gold, #e8b33e) 35%, transparent) 0%,
          transparent 68%
        );
        opacity: 0;
        pointer-events: none;
      }

      .level-up--motion .level-up__burst {
        animation: level-up-burst 1.1s ease-out both;
      }

      .level-up__ring {
        position: absolute;
        z-index: 1;
        width: min(280px, 52vw);
        height: min(280px, 52vw);
        border-radius: 50%;
        border: 2px solid color-mix(in srgb, var(--color-gold, #e8b33e) 55%, transparent);
        opacity: 0;
        pointer-events: none;
      }

      .level-up--motion .level-up__ring {
        animation: level-up-ring 1.35s ease-out both;
      }

      .level-up__card {
        position: relative;
        z-index: 2;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        padding: 28px 36px 24px;
        border-radius: 18px;
        background: color-mix(in srgb, var(--color-surface, #121826) 92%, #000);
        border: 1px solid color-mix(in srgb, var(--color-gold, #e8b33e) 40%, transparent);
        box-shadow:
          0 24px 60px rgba(0, 0, 0, 0.55),
          0 0 0 1px rgba(255, 246, 214, 0.06) inset;
        text-align: center;
        max-width: min(360px, calc(100vw - 40px));
      }

      .level-up--motion .level-up__card {
        animation: level-up-card 0.55s cubic-bezier(0.22, 1, 0.36, 1) both;
      }

      .level-up__hex {
        width: 88px;
        height: 88px;
        display: grid;
        place-items: center;
        margin-bottom: 4px;
        clip-path: polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%);
        background: linear-gradient(
          145deg,
          var(--color-gold-bright, #f5be42),
          var(--color-gold, #e8b33e) 55%,
          #a67c1a
        );
        box-shadow: 0 8px 24px rgba(232, 179, 62, 0.35);
      }

      .level-up--motion .level-up__hex {
        animation: level-up-hex 0.7s cubic-bezier(0.22, 1, 0.36, 1) 0.08s both;
      }

      .level-up__rank {
        font-size: 2rem;
        font-weight: 750;
        line-height: 1;
        color: #1a1408;
      }

      .level-up__eyebrow {
        margin: 0;
        font-size: 0.75rem;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--color-gold, #e8b33e);
        opacity: 0.9;
      }

      .level-up__title {
        margin: 0;
        font-size: 1.45rem;
        font-weight: 650;
        color: var(--color-text, #f3f4f6);
      }

      .level-up__hint {
        margin: 6px 0 0;
        font-size: 0.8rem;
        opacity: 0.55;
        color: var(--color-text, #f3f4f6);
      }

      @keyframes level-up-fade {
        from {
          opacity: 0;
        }
        to {
          opacity: 1;
        }
      }

      @keyframes level-up-card {
        from {
          opacity: 0;
          transform: translateY(18px) scale(0.94);
        }
        to {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
      }

      @keyframes level-up-hex {
        from {
          opacity: 0;
          transform: scale(0.6) rotate(-8deg);
        }
        to {
          opacity: 1;
          transform: scale(1) rotate(0deg);
        }
      }

      @keyframes level-up-burst {
        0% {
          opacity: 0;
          transform: scale(0.4);
        }
        35% {
          opacity: 0.9;
        }
        100% {
          opacity: 0;
          transform: scale(1.35);
        }
      }

      @keyframes level-up-ring {
        0% {
          opacity: 0.85;
          transform: scale(0.55);
        }
        100% {
          opacity: 0;
          transform: scale(1.45);
        }
      }

      @keyframes level-up-fall {
        0% {
          transform: translate3d(0, 0, 0) rotate(0deg) scaleX(1);
          opacity: 1;
        }
        80% {
          opacity: 1;
        }
        100% {
          transform: translate3d(var(--drift, 40px), var(--fall, 900px), 0)
            rotate(var(--spin, 720deg)) scaleX(-1);
          opacity: 0;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .level-up,
        .level-up__card,
        .level-up__hex,
        .level-up__burst,
        .level-up__ring,
        .level-up__piece {
          animation: none !important;
        }
        .level-up__burst,
        .level-up__ring,
        .level-up__confetti {
          display: none;
        }
      }
    `,
  ],
})
export class LevelUpOverlayComponent {
  private readonly i18n = inject(TranslateService);
  private readonly prefs = inject(AppPreferencesService);

  readonly visible = signal(false);
  readonly motionOn = signal(true);
  readonly title = signal('');
  readonly subtitle = signal('');
  readonly dismissHint = signal('');
  readonly level = signal(0);
  readonly pieces = signal<ConfettiPiece[]>([]);

  private hideTimer: ReturnType<typeof setTimeout> | null = null;

  @Input() set trigger(value: { level: number; tick: number } | null) {
    if (!value) return;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animPref = this.prefs.animationsEnabled();
    // Card slam follows Settings → Animations; confetti only respects OS reduced-motion.
    const cardMotion = animPref && !reducedMotion;
    const confettiOn = !reducedMotion;

    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }

    this.motionOn.set(cardMotion);
    this.level.set(value.level);
    this.title.set(this.i18n.t('gamification.levelUp'));
    this.subtitle.set(this.i18n.t('gamification.levelN', { level: value.level }));
    this.dismissHint.set(this.i18n.t('gamification.levelUpDismiss'));
    this.pieces.set(confettiOn ? this.buildConfetti() : []);
    this.visible.set(true);

    this.hideTimer = setTimeout(() => this.dismiss(), confettiOn ? 6500 : 3200);
  }

  dismiss(): void {
    this.visible.set(false);
    this.pieces.set([]);
    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
  }

  /**
   * High-contrast CSS confetti spread across the viewport at open.
   * Always animated fall — independent of Settings → Animations.
   */
  private buildConfetti(): ConfettiPiece[] {
    const colors = [
      '#ffe566',
      '#ffffff',
      '#f5be42',
      '#ff9f43',
      '#fff6d6',
      '#7dffb3',
      '#e8b33e',
      '#ff6b6b',
    ];
    const count = 80;
    const fallPx =
      typeof window !== 'undefined' ? Math.max(window.innerHeight * 1.15, 700) : 900;
    const out: ConfettiPiece[] = [];

    for (let i = 0; i < count; i++) {
      const kind = i % 3;
      const width = kind === 0 ? 14 + (i % 7) : kind === 1 ? 16 + (i % 6) : 10 + (i % 5);
      const height = kind === 0 ? 20 + (i % 8) : kind === 1 ? width : 24 + (i % 9);
      const radius = kind === 1 ? '50%' : kind === 0 ? '3px' : '2px';
      const duration = 3.4 + (i % 8) * 0.18;
      // Start 20–75% through the fall so the screen is full of pieces immediately.
      const progress = 0.2 + ((i % 12) / 11) * 0.55;
      const delay = -(duration * progress);
      out.push({
        left: `${((i * 13 + 7) % 100)}%`,
        top: `${-24 - (i % 5) * 8}px`,
        delay: `${delay.toFixed(3)}s`,
        duration: `${duration.toFixed(3)}s`,
        drift: `${((i * 53) % 260) - 130}px`,
        fall: `${Math.round(fallPx)}px`,
        spin: `${480 + (i % 6) * 120}deg`,
        color: colors[i % colors.length],
        width: `${width}px`,
        height: `${height}px`,
        radius,
      });
    }
    return out;
  }
}
