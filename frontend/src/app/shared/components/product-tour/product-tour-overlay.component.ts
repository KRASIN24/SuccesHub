import {
  Component,
  DestroyRef,
  HostListener,
  computed,
  effect,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ProductTourService, TourPlacement } from './product-tour.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { TranslateService } from '../../../core/i18n/translate.service';

/**
 * Spotlight overlay for the product tour.
 * z-index 1050 — below level-up slam (1100), above shell chrome.
 */
@Component({
  selector: 'app-product-tour-overlay',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  template: `
    @if (tour.active()) {
      <div
        class="tour-root"
        role="dialog"
        [attr.aria-label]="'tour.dialogLabel' | translate"
        [class.tour-root--resolving]="tour.resolving()"
        [class.tour-root--pass-through]="allowTargetClick()"
      >
        <div
          class="tour-dim"
          [class.tour-dim--cutout]="!!highlightStyle()"
          [class.tour-dim--pass]="allowTargetClick()"
          aria-hidden="true"
        ></div>
        @if (highlightStyle(); as box) {
          <div
            class="tour-spotlight"
            [class.tour-spotlight--pulse]="pulseSpotlight()"
            [ngStyle]="box"
            aria-hidden="true"
          ></div>
        }
        <div
          class="tour-card"
          [class.tour-card--fallback]="!tour.targetRect()"
          [attr.data-placement]="cardPlacement()"
          [ngStyle]="cardStyle()"
        >
          <p class="tour-card__step">
            {{ i18n.t('tour.stepOf', { n: stepNumber(), total: tour.steps.length }) }}
          </p>
          @if (step(); as s) {
            <h2 class="tour-card__title">{{ s.titleKey | translate }}</h2>
            <p class="tour-card__body">{{ s.bodyKey | translate }}</p>
          }
          @if (hintKey(); as hint) {
            <p class="tour-card__hint">{{ hint | translate }}</p>
          }
          <div class="tour-card__actions">
            <button
              type="button"
              class="tour-btn tour-btn--ghost"
              [disabled]="stepNumber() <= 1"
              (click)="onPrevious()"
            >
              {{ 'tour.previous' | translate }}
            </button>
            <div class="tour-card__actions-end">
              <button type="button" class="tour-btn tour-btn--ghost" (click)="onSkip()">
                {{ 'tour.skip' | translate }}
              </button>
              <button
                type="button"
                class="tour-btn tour-btn--primary"
                [disabled]="!tour.canGoNext()"
                (click)="onNext()"
              >
                {{ isLast() ? ('tour.finish' | translate) : ('tour.next' | translate) }}
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .tour-root {
        position: fixed;
        inset: 0;
        z-index: 1050;
        pointer-events: none;
      }
      .tour-root--resolving .tour-card {
        opacity: 0.55;
      }
      .tour-root--resolving .tour-spotlight {
        opacity: 0.45;
      }
      .tour-dim {
        position: absolute;
        inset: 0;
        background: rgba(4, 8, 16, 0.62);
        pointer-events: auto;
      }
      .tour-dim--cutout {
        background: transparent;
      }
      .tour-dim--pass {
        pointer-events: none;
      }
      .tour-spotlight {
        position: fixed;
        border-radius: 12px;
        box-shadow:
          0 0 0 9999px rgba(4, 8, 16, 0.62),
          0 0 0 2px rgba(212, 175, 55, 0.85);
        pointer-events: none;
        transition:
          top 0.32s cubic-bezier(0.22, 1, 0.36, 1),
          left 0.32s cubic-bezier(0.22, 1, 0.36, 1),
          width 0.32s cubic-bezier(0.22, 1, 0.36, 1),
          height 0.32s cubic-bezier(0.22, 1, 0.36, 1),
          opacity 0.22s ease;
        z-index: 1;
      }
      .tour-spotlight--pulse {
        animation: tour-pulse 1.4s ease-in-out infinite;
      }
      @keyframes tour-pulse {
        0%,
        100% {
          box-shadow:
            0 0 0 9999px rgba(4, 8, 16, 0.62),
            0 0 0 2px rgba(212, 175, 55, 0.85);
        }
        50% {
          box-shadow:
            0 0 0 9999px rgba(4, 8, 16, 0.55),
            0 0 0 3px rgba(245, 190, 66, 1),
            0 0 18px 4px rgba(245, 190, 66, 0.45);
        }
      }
      .tour-card {
        position: fixed;
        z-index: 2;
        pointer-events: auto;
        width: min(360px, calc(100vw - 32px));
        max-height: calc(100vh - 32px);
        overflow: auto;
        padding: 18px 18px 14px;
        border-radius: 14px;
        background: var(--color-surface, #121826);
        border: 1px solid rgba(212, 175, 55, 0.35);
        color: var(--color-text, #f3f4f6);
        box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
        transition:
          top 0.32s cubic-bezier(0.22, 1, 0.36, 1),
          left 0.32s cubic-bezier(0.22, 1, 0.36, 1),
          opacity 0.22s ease;
      }
      .tour-card--fallback {
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
      }
      /* Beak pointing toward the spotlighted control */
      .tour-card[data-placement='above']::after,
      .tour-card[data-placement='below']::after,
      .tour-card[data-placement='left']::after,
      .tour-card[data-placement='right']::after {
        content: '';
        position: absolute;
        width: 12px;
        height: 12px;
        background: var(--color-surface, #121826);
        border: 1px solid rgba(212, 175, 55, 0.35);
        transform: rotate(45deg);
        pointer-events: none;
      }
      .tour-card[data-placement='above']::after {
        bottom: -7px;
        left: 50%;
        margin-left: -6px;
        border-top: none;
        border-left: none;
      }
      .tour-card[data-placement='below']::after {
        top: -7px;
        left: 50%;
        margin-left: -6px;
        border-bottom: none;
        border-right: none;
      }
      .tour-card[data-placement='left']::after {
        right: -7px;
        top: 28%;
        border-bottom: none;
        border-left: none;
      }
      .tour-card[data-placement='right']::after {
        left: -7px;
        top: 28%;
        border-top: none;
        border-right: none;
      }
      .tour-card--fallback::after {
        display: none;
      }
      .tour-card__step {
        margin: 0 0 6px;
        font-size: 0.75rem;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        opacity: 0.65;
      }
      .tour-card__title {
        margin: 0 0 8px;
        font-size: 1.15rem;
        font-weight: 650;
      }
      .tour-card__body {
        margin: 0 0 10px;
        font-size: 0.95rem;
        line-height: 1.45;
        opacity: 0.9;
      }
      .tour-card__hint {
        margin: 0 0 12px;
        font-size: 0.85rem;
        line-height: 1.4;
        color: var(--color-primary, #f5be42);
      }
      .tour-card__actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-top: 4px;
      }
      .tour-card__actions-end {
        display: flex;
        gap: 8px;
      }
      .tour-btn {
        border: none;
        border-radius: 8px;
        padding: 8px 14px;
        font: inherit;
        cursor: pointer;
      }
      .tour-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
      .tour-btn--ghost {
        background: transparent;
        color: inherit;
        opacity: 0.85;
      }
      .tour-btn--primary {
        background: rgba(212, 175, 55, 0.92);
        color: #111827;
        font-weight: 600;
      }
    `,
  ],
})
export class ProductTourOverlayComponent {
  readonly tour = inject(ProductTourService);
  readonly i18n = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly step = computed(() => this.tour.currentStep());
  readonly stepNumber = computed(() => this.tour.stepIndex() + 1);
  readonly isLast = computed(
    () => this.tour.stepIndex() >= this.tour.steps.length - 1
  );
  readonly allowTargetClick = computed(() => !!this.step()?.allowTargetClick);

  readonly pulseSpotlight = computed(
    () =>
      this.tour.pulseStarterCheckbox() ||
      this.tour.pulseVaultOpen() ||
      this.tour.pulseDummyStrike()
  );

  readonly hintKey = computed(() => {
    if (this.tour.pulseStarterCheckbox()) {
      return 'tour.hintClickCheckbox';
    }
    if (this.tour.pulseDummyStrike()) {
      return 'tour.hintClickStrike';
    }
    if (this.tour.pulseVaultOpen()) {
      return 'tour.hintClickOpen';
    }
    if (this.step()?.requireEquip && !this.tour.equipped() && !this.tour.canGoNext()) {
      return 'tour.hintEquip';
    }
    return null;
  });

  constructor() {
    effect(() => {
      const active = this.tour.active();
      const lock = !!this.step()?.lockScroll && active;
      this.applyScrollLock(lock);
    });
    this.destroyRef.onDestroy(() => this.applyScrollLock(false));
  }

  private applyScrollLock(lock: boolean): void {
    const html = document.documentElement;
    const body = document.body;
    const main = document.querySelector('main');
    if (lock) {
      html.style.overflow = 'hidden';
      body.style.overflow = 'hidden';
      if (main instanceof HTMLElement) {
        main.style.overflow = 'hidden';
      }
    } else {
      html.style.overflow = '';
      body.style.overflow = '';
      if (main instanceof HTMLElement) {
        main.style.overflow = '';
      }
    }
  }

  readonly highlightStyle = computed(() => {
    const rect = this.tour.targetRect();
    if (!rect || rect.width < 2 || rect.height < 2) {
      return null;
    }
    const pad = 6;
    return {
      top: `${Math.max(0, rect.top - pad)}px`,
      left: `${Math.max(0, rect.left - pad)}px`,
      width: `${Math.min(window.innerWidth, rect.width + pad * 2)}px`,
      height: `${Math.min(window.innerHeight, rect.height + pad * 2)}px`,
    };
  });

  readonly cardPlacement = computed((): TourPlacement => {
    return this.step()?.placement ?? 'auto';
  });

  readonly cardStyle = computed(() => {
    const rect = this.tour.cardAnchorRect() ?? this.tour.targetRect();
    if (!rect) {
      return {};
    }
    return this.placeCard(rect, this.cardPlacement());
  });

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.tour.active()) {
      void this.tour.skip();
    }
  }

  onNext(): void {
    void this.tour.next();
  }

  onPrevious(): void {
    void this.tour.previous();
  }

  onSkip(): void {
    void this.tour.skip();
  }

  private placeCard(
    rect: DOMRect,
    prefer: TourPlacement
  ): { top: string; left: string } {
    const margin = 16;
    const gap = prefer === 'above' || prefer === 'below' ? 22 : 14;
    const cardW = Math.min(360, window.innerWidth - margin * 2);
    const measured = document.querySelector('.tour-card') as HTMLElement | null;
    const cardH = Math.min(
      Math.max(measured?.offsetHeight ?? 280, 240),
      window.innerHeight - margin * 2
    );
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const centerLeft = rect.left + rect.width / 2 - cardW / 2;

    const candidates: Array<{ top: number; left: number; score: number }> = [];

    const push = (top: number, left: number, weight: number) => {
      const clampedTop = Math.min(Math.max(margin, top), vh - cardH - margin);
      const clampedLeft = Math.min(Math.max(margin, left), vw - cardW - margin);
      const overlap =
        Math.max(
          0,
          Math.min(clampedLeft + cardW, rect.right) - Math.max(clampedLeft, rect.left)
        ) *
        Math.max(
          0,
          Math.min(clampedTop + cardH, rect.bottom) - Math.max(clampedTop, rect.top)
        );
      const overflow =
        Math.max(0, margin - top) +
        Math.max(0, top + cardH + margin - vh) +
        Math.max(0, margin - left) +
        Math.max(0, left + cardW + margin - vw);
      candidates.push({
        top: clampedTop,
        left: clampedLeft,
        score: weight * 1000 - overlap - overflow * 40,
      });
    };

    const midTop = rect.top + rect.height / 2 - cardH / 2;
    const right = {
      top: midTop,
      left: rect.right + gap,
      w: prefer === 'right' ? 12 : 4,
    };
    const left = {
      top: midTop,
      left: rect.left - gap - cardW,
      w: prefer === 'left' ? 12 : 4,
    };
    // Center horizontally on the target for above/below (Vault OPEN, missions strip).
    const below = {
      top: rect.bottom + gap,
      left: centerLeft,
      w: prefer === 'below' ? 12 : 1.5,
    };
    const above = {
      top: rect.top - gap - cardH,
      left: centerLeft,
      w: prefer === 'above' ? 12 : 1.5,
    };

    const order =
      prefer === 'right'
        ? [right, left, below, above]
        : prefer === 'left'
          ? [left, right, below, above]
          : prefer === 'above'
            ? [above, left, right, below]
            : prefer === 'below'
              ? [below, right, left, above]
              : [right, left, below, above];

    order.forEach((c, i) => push(c.top, c.left, c.w + (3 - i) * 0.1));
    // Last resort: pin to the preferred edge without covering the target.
    if (prefer === 'left') {
      push(midTop, margin, 3);
    } else if (prefer === 'right') {
      push(midTop, vw - cardW - margin, 3);
    } else if (prefer === 'above') {
      push(margin, centerLeft, 4);
    } else if (prefer === 'below') {
      push(vh - cardH - margin, centerLeft, 4);
    } else {
      push(vh / 2 - cardH / 2, vw - cardW - margin, 1);
    }

    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    return { top: `${best.top}px`, left: `${best.left}px` };
  }
}
