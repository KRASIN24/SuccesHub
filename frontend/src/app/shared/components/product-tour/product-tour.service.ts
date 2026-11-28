import { Injectable, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import { ProfileService } from '../../../core/services/profile.service';
import { TaskService } from '../../../core/services/task.service';
import { GoalService } from '../../../core/services/goal.service';
import { LootPendingService } from '../../../core/services/loot-pending.service';
import { GamificationService } from '../../../core/services/gamification.service';

export type TourPlacement = 'auto' | 'right' | 'left' | 'below' | 'above';

export interface ProductTourStep {
  id: string;
  route: string;
  /** `data-tour` attribute value on the highlight target. Empty = centered card, no spotlight. */
  target: string;
  titleKey: string;
  bodyKey: string;
  /** Preferred tooltip side relative to the spotlight (or cardAnchor). */
  placement?: TourPlacement;
  /** Place the card relative to this `data-tour` instead of the spotlight target. */
  cardAnchor?: string;
  /** Open the sidebar when highlighting nav. */
  openSidenav?: boolean;
  /** Interactive: Next waits until starter quest is completed. */
  requireStarterComplete?: boolean;
  /** Interactive: Next waits until a pending vault box is opened. */
  requireVaultOpen?: boolean;
  /** Interactive: Next waits until a cosmetic is equipped. */
  requireEquip?: boolean;
  /** Interactive: Next waits until Tour Training Dummy is slain. */
  requireDummyDefeated?: boolean;
  /** Let clicks reach the spotlighted UI (checkbox, OPEN, equip chips). */
  allowTargetClick?: boolean;
  /** scrollIntoView block alignment when locating the target. */
  scrollBlock?: ScrollLogicalPosition;
  /** Scroll window to top before locating (avoids overshoot on long pages). */
  scrollTopFirst?: boolean;
  /** Lock page scroll while this step is active (vault / equip). */
  lockScroll?: boolean;
}

export const PRODUCT_TOUR_STEPS: ProductTourStep[] = [
  {
    id: 'welcome',
    route: '/dashboard',
    target: '',
    titleKey: 'tour.welcomeTitle',
    bodyKey: 'tour.welcomeBody',
  },
  {
    id: 'nav',
    route: '/dashboard',
    target: 'tour-sidebar',
    titleKey: 'tour.navTitle',
    bodyKey: 'tour.navBody',
    openSidenav: true,
    placement: 'right',
  },
  {
    id: 'progress',
    route: '/dashboard',
    target: 'tour-dashboard-progress',
    titleKey: 'tour.progressTitle',
    bodyKey: 'tour.progressBody',
    placement: 'below',
    scrollBlock: 'center',
  },
  {
    id: 'missions',
    route: '/dashboard',
    target: 'tour-dashboard-missions',
    titleKey: 'tour.missionsTitle',
    bodyKey: 'tour.missionsBody',
    placement: 'above',
    scrollBlock: 'center',
  },
  {
    id: 'tasks',
    route: '/tasks',
    target: 'tour-starter-quest',
    titleKey: 'tour.tasksTitle',
    bodyKey: 'tour.tasksBody',
    placement: 'right',
    cardAnchor: 'tour-add-category',
    requireStarterComplete: true,
    allowTargetClick: true,
    scrollBlock: 'nearest',
    scrollTopFirst: true,
  },
  {
    id: 'campaigns',
    route: '/campaigns',
    target: 'tour-campaign-strike',
    titleKey: 'tour.campaignsTitle',
    bodyKey: 'tour.campaignsBody',
    placement: 'right',
    requireDummyDefeated: true,
    allowTargetClick: true,
    scrollBlock: 'nearest',
    scrollTopFirst: true,
  },
  {
    id: 'vault',
    route: '/vault',
    target: 'tour-loot-open',
    titleKey: 'tour.vaultTitle',
    bodyKey: 'tour.vaultBody',
    // Above OPEN so the card never covers the CTA (bottom-center control).
    placement: 'above',
    requireVaultOpen: true,
    allowTargetClick: true,
    lockScroll: true,
    scrollBlock: 'center',
  },
  {
    id: 'equip',
    route: '/profile',
    target: 'tour-profile-inventory',
    titleKey: 'tour.profileTitle',
    bodyKey: 'tour.profileBody',
    placement: 'left',
    requireEquip: true,
    allowTargetClick: true,
    lockScroll: true,
    scrollBlock: 'nearest',
    scrollTopFirst: true,
  },
  {
    id: 'calendar',
    route: '/profile',
    target: 'tour-profile-streak',
    titleKey: 'tour.calendarTitle',
    bodyKey: 'tour.calendarBody',
    placement: 'below',
    scrollBlock: 'nearest',
    scrollTopFirst: true,
  },
  {
    id: 'shields',
    route: '/profile',
    target: 'tour-profile-shields-boosts',
    titleKey: 'tour.shieldsTitle',
    bodyKey: 'tour.shieldsBody',
    placement: 'left',
    scrollBlock: 'nearest',
    scrollTopFirst: true,
  },
  {
    id: 'seal',
    route: '/dashboard',
    target: 'tour-dashboard-seal-day',
    titleKey: 'tour.sealTitle',
    bodyKey: 'tour.sealBody',
    placement: 'below',
    scrollBlock: 'nearest',
    scrollTopFirst: true,
  },
  {
    id: 'done',
    route: '/dashboard',
    target: 'tour-nav-settings',
    titleKey: 'tour.doneTitle',
    bodyKey: 'tour.doneBody',
    openSidenav: true,
    placement: 'right',
    scrollTopFirst: true,
  },
];

const STARTER_TASK_TITLE = 'Starter quest';
const STARTER_CAMPAIGN_NAME = 'Tour Training Dummy';
const TOUR_TITLE_KEY = 'TITLE_NEWBIE';
const TOUR_FRAME_KEY = 'FRAME_BRONZE_CIRCUIT';

/**
 * Spotlight product tour with Previous/Next, clamped placement, and interactive loop beats.
 * Auto-start is gated by profile.tutorialCompleted; Settings can force replay.
 */
@Injectable({ providedIn: 'root' })
export class ProductTourService {
  private readonly router = inject(Router);
  private readonly profileService = inject(ProfileService);
  private readonly taskService = inject(TaskService);
  private readonly goalService = inject(GoalService);
  private readonly lootPending = inject(LootPendingService);
  private readonly gamification = inject(GamificationService);

  private readonly activeState = signal(false);
  private readonly stepIndexState = signal(0);
  private readonly targetRectState = signal<DOMRect | null>(null);
  private readonly cardAnchorRectState = signal<DOMRect | null>(null);
  private readonly resolvingState = signal(false);
  private readonly starterTaskIdState = signal<string | null>(null);
  private readonly starterDoneState = signal(false);
  private readonly dummyCampaignIdState = signal<string | null>(null);
  private readonly dummyDefeatedState = signal(false);
  /** Bumped when the tour (re)seeds the Training Dummy so Campaigns can soft-refresh. */
  private readonly campaignsSeedTickState = signal(0);
  private readonly tourBoxIdState = signal<string | null>(null);
  private readonly tourBoxTypeState = signal<string | null>(null);
  private readonly vaultOpenedState = signal(false);
  private readonly equippedState = signal(false);
  private readonly actionBusyState = signal(false);

  readonly active = this.activeState.asReadonly();
  readonly stepIndex = this.stepIndexState.asReadonly();
  readonly targetRect = this.targetRectState.asReadonly();
  readonly cardAnchorRect = this.cardAnchorRectState.asReadonly();
  readonly resolving = this.resolvingState.asReadonly();
  readonly starterTaskId = this.starterTaskIdState.asReadonly();
  readonly starterDone = this.starterDoneState.asReadonly();
  readonly dummyCampaignId = this.dummyCampaignIdState.asReadonly();
  readonly dummyDefeated = this.dummyDefeatedState.asReadonly();
  readonly campaignsSeedTick = this.campaignsSeedTickState.asReadonly();
  readonly tourBoxId = this.tourBoxIdState.asReadonly();
  readonly tourBoxType = this.tourBoxTypeState.asReadonly();
  readonly vaultOpened = this.vaultOpenedState.asReadonly();
  readonly equipped = this.equippedState.asReadonly();
  readonly actionBusy = this.actionBusyState.asReadonly();

  readonly steps = PRODUCT_TOUR_STEPS;

  private autoStartAttempted = false;
  private sidenavOpener: (() => void) | null = null;
  private locateToken = 0;

  registerSidenavOpener(fn: () => void): void {
    this.sidenavOpener = fn;
  }

  currentStep(): ProductTourStep | null {
    if (!this.activeState()) {
      return null;
    }
    return this.steps[this.stepIndexState()] ?? null;
  }

  /** True while the tasks step waits for the starter checkbox click. */
  pulseStarterCheckbox(): boolean {
    const step = this.currentStep();
    return (
      !!step?.requireStarterComplete &&
      !!this.starterTaskIdState() &&
      !this.starterDoneState()
    );
  }

  /** True while the vault step waits for the real OPEN click. */
  pulseVaultOpen(): boolean {
    const step = this.currentStep();
    return (
      !!step?.requireVaultOpen &&
      !!this.tourBoxIdState() &&
      !this.vaultOpenedState()
    );
  }

  /** True while campaigns step waits for Final Strike on the dummy. */
  pulseDummyStrike(): boolean {
    const step = this.currentStep();
    return (
      !!step?.requireDummyDefeated &&
      !!this.dummyCampaignIdState() &&
      !this.dummyDefeatedState()
    );
  }

  canGoNext(): boolean {
    const step = this.currentStep();
    if (!step) {
      return false;
    }
    if (step.requireStarterComplete) {
      if (!this.starterTaskIdState()) {
        return true;
      }
      if (!this.starterDoneState()) {
        return false;
      }
    }
    if (step.requireDummyDefeated) {
      if (!this.dummyCampaignIdState()) {
        return true;
      }
      if (!this.dummyDefeatedState()) {
        return false;
      }
    }
    if (step.requireVaultOpen) {
      if (!this.tourBoxIdState()) {
        return true;
      }
      if (!this.vaultOpenedState()) {
        return false;
      }
    }
    if (step.requireEquip) {
      if (this.equippedState()) {
        return true;
      }
      // No cosmetic to equip yet — don't trap.
      return !this.hasUnequippedCosmeticHint;
    }
    return true;
  }

  private hasUnequippedCosmeticHint = false;

  maybeAutoStart(tutorialCompleted: boolean | undefined | null): void {
    if (tutorialCompleted === true || this.autoStartAttempted || this.activeState()) {
      return;
    }
    this.autoStartAttempted = true;
    void this.start({ force: false });
  }

  async start(options?: { force?: boolean }): Promise<void> {
    const force = options?.force === true;
    if (this.activeState() && !force) {
      return;
    }
    this.autoStartAttempted = true;
    this.starterDoneState.set(false);
    this.starterTaskIdState.set(null);
    this.dummyCampaignIdState.set(null);
    this.dummyDefeatedState.set(false);
    this.tourBoxIdState.set(null);
    this.tourBoxTypeState.set(null);
    this.vaultOpenedState.set(false);
    this.equippedState.set(false);
    this.hasUnequippedCosmeticHint = false;
    this.targetRectState.set(null);
    this.cardAnchorRectState.set(null);
    this.stepIndexState.set(0);
    this.activeState.set(true);
    this.resolvingState.set(true);
    await this.seedStarterContent();
    await this.showStep(0);
  }

  async next(): Promise<void> {
    if (!this.activeState() || !this.canGoNext()) {
      return;
    }
    const nextIndex = this.stepIndexState() + 1;
    if (nextIndex >= this.steps.length) {
      await this.finish();
      return;
    }
    this.stepIndexState.set(nextIndex);
    await this.showStep(nextIndex);
  }

  async previous(): Promise<void> {
    if (!this.activeState()) {
      return;
    }
    const prev = this.stepIndexState() - 1;
    if (prev < 0) {
      return;
    }
    this.stepIndexState.set(prev);
    await this.showStep(prev);
  }

  async skip(): Promise<void> {
    await this.completeAndStop();
  }

  async finish(): Promise<void> {
    await this.completeAndStop();
  }

  notifyTaskCompleted(taskId: string): void {
    if (taskId && taskId === this.starterTaskIdState()) {
      this.starterDoneState.set(true);
      this.lootPending.refresh();
      const step = this.currentStep();
      if (step?.id === 'tasks') {
        void this.relocateCurrent();
      }
    }
  }

  /** Called after a campaign Strike; unlocks the dummy step when the tour boss falls. */
  notifyCampaignStrike(goalId: string, goalCompleted: boolean): void {
    if (!this.activeState() || !goalCompleted) {
      return;
    }
    if (goalId && goalId === this.dummyCampaignIdState()) {
      this.dummyDefeatedState.set(true);
      this.lootPending.refresh();
      void this.ensureTourLootBox();
      const step = this.currentStep();
      if (step?.id === 'campaigns') {
        void this.relocateCurrent();
      }
    }
  }

  /** Called when the Vault page finishes opening a box (animation path). */
  notifyVaultOpened(boxId?: string): void {
    if (!this.activeState()) {
      return;
    }
    if (boxId && this.tourBoxIdState() && boxId !== this.tourBoxIdState()) {
      // Still count it — any open during the vault step counts.
    }
    this.vaultOpenedState.set(true);
    void this.ensureTourCosmetics();
    const step = this.currentStep();
    if (step?.id === 'vault') {
      void this.relocateCurrent();
    }
  }

  notifyCosmeticEquipped(): void {
    if (!this.activeState()) {
      return;
    }
    this.equippedState.set(true);
    this.hasUnequippedCosmeticHint = false;
  }

  private async completeAndStop(): Promise<void> {
    this.activeState.set(false);
    this.targetRectState.set(null);
    this.cardAnchorRectState.set(null);
    this.resolvingState.set(false);
    this.locateToken++;
    try {
      await firstValueFrom(
        this.profileService.updatePreferences({ tutorialCompleted: true })
      );
    } catch {
      /* best-effort */
    }
  }

  private async seedStarterContent(): Promise<void> {
    try {
      let categories = await firstValueFrom(this.taskService.getCategories());
      let category = categories.find((c) => c.grantXp) ?? categories[0];
      if (!category) {
        category = await firstValueFrom(
          this.taskService.createCategory({
            name: 'Starter',
            tag: 'TOUR',
            grantXp: true,
            sortOrder: 0,
          })
        );
      }

      const existing = await firstValueFrom(this.taskService.getTasks());
      const doneStarter = existing.find(
        (t) => t.title === STARTER_TASK_TITLE && t.status === 'DONE'
      );
      let starter = existing.find(
        (t) => t.title === STARTER_TASK_TITLE && t.status !== 'DONE'
      );
      // Replay: reuse completed starter — do not mint another XP-earning quest.
      if (!starter && doneStarter) {
        this.starterTaskIdState.set(doneStarter.id);
        this.starterDoneState.set(true);
        starter = doneStarter;
      } else if (!starter) {
        starter = await firstValueFrom(
          this.taskService.createTask({
            categoryId: category.id,
            title: STARTER_TASK_TITLE,
            description: 'Tour starter — complete this to feel the XP loop.',
            xpReward: 40,
            difficulty: 5,
            durationMinutes: 5,
            priority: 1,
          })
        );
      }
      this.starterTaskIdState.set(starter.id);
      if (starter.status === 'DONE') {
        this.starterDoneState.set(true);
      } else {
        try {
          await firstValueFrom(this.taskService.scheduleTasks([starter.id]));
        } catch {
          /* already scheduled is fine */
        }
      }

      const dummy = await this.ensureTourDummyCampaign();
      if (dummy && starter.status !== 'DONE' && !starter.goalId) {
        try {
          await firstValueFrom(this.goalService.attachTask(dummy.id, starter.id));
        } catch {
          /* ignore if already linked */
        }
      }

      await this.ensureTourLootBox();
    } catch {
      /* tour still works as info-only if seed fails */
    }
  }

  /**
   * Creates or reuses Tour Training Dummy. Called at tour start and again
   * before the campaigns step so the card exists before Campaigns loads.
   * xpReward is 0 so Settings replay cannot farm campaign XP.
   */
  private async ensureTourDummyCampaign(): Promise<{ id: string } | null> {
    try {
      const [active, completed] = await Promise.all([
        firstValueFrom(this.goalService.getGoals('ACTIVE')),
        firstValueFrom(this.goalService.getGoals('COMPLETED')),
      ]);
      const slain = completed.find((g) => g.name === STARTER_CAMPAIGN_NAME);
      if (slain) {
        this.dummyCampaignIdState.set(slain.id);
        this.dummyDefeatedState.set(true);
        this.campaignsSeedTickState.update((n) => n + 1);
        return slain;
      }
      let dummy = active.find((g) => g.name === STARTER_CAMPAIGN_NAME);
      if (!dummy) {
        // Soft HP so completing the starter banks damage for Final Strike.
        dummy = await firstValueFrom(
          this.goalService.createGoal({
            name: STARTER_CAMPAIGN_NAME,
            tier: 'Standard Beast',
            targetDescription: 'A soft target for the product tour.',
            targetValue: 10,
            currentProgress: 0,
            xpReward: 0,
            icon: 'fitness_center',
            featured: true,
          })
        );
      } else if (dummy.xpReward !== 0) {
        // Zero campaign XP so Settings replay cannot farm Strike rewards.
        dummy = await firstValueFrom(
          this.goalService.updateGoal(dummy.id, {
            name: dummy.name,
            tier: dummy.tier,
            targetDescription: dummy.targetDescription,
            targetValue: dummy.targetValue,
            currentProgress: dummy.currentProgress,
            xpReward: 0,
            icon: dummy.icon,
            featured: dummy.featured,
          })
        );
      }
      this.dummyCampaignIdState.set(dummy.id);
      this.dummyDefeatedState.set(false);
      this.campaignsSeedTickState.update((n) => n + 1);
      return dummy;
    } catch {
      return null;
    }
  }

  /** Prefer pending Welcome Gift; never mint a new chest on replay. */
  private async ensureTourLootBox(): Promise<void> {
    if (this.tourBoxIdState()) {
      return;
    }
    try {
      const pending = await firstValueFrom(this.gamification.getPendingLootBoxes());
      const welcome =
        pending.find((b) => b.source === 'WELCOME_GIFT') ?? pending[0];
      if (welcome) {
        this.tourBoxIdState.set(welcome.id);
        this.tourBoxTypeState.set(welcome.boxType);
        if (this.vaultOpenedState() === false && welcome.status === 'OPENED') {
          this.vaultOpenedState.set(true);
        }
      }
    } catch {
      /* vault step stays informational */
    }
  }

  /** Best-effort starter cosmetics so the equip step has something to wear. */
  private async ensureTourCosmetics(): Promise<void> {
    try {
      let inv = await firstValueFrom(this.gamification.getInventory());
      const hasCosmetic = inv.some(
        (i) => i.reward.type === 'TITLE' || i.reward.type === 'FRAME' || i.reward.type === 'AVATAR_FRAME'
      );
      if (!hasCosmetic) {
        try {
          await firstValueFrom(this.gamification.devGrantInventory(TOUR_TITLE_KEY, 1));
          await firstValueFrom(this.gamification.devGrantInventory(TOUR_FRAME_KEY, 1));
          inv = await firstValueFrom(this.gamification.getInventory());
        } catch {
          /* enableDevGrants off — equip step becomes informational */
        }
      }
      const unequipped = inv.some(
        (i) =>
          !i.equipped &&
          (i.reward.type === 'TITLE' ||
            i.reward.type === 'FRAME' ||
            i.reward.type === 'AVATAR_FRAME')
      );
      this.hasUnequippedCosmeticHint = unequipped;
      if (inv.some((i) => i.equipped && (i.reward.type === 'TITLE' || i.reward.type === 'FRAME' || i.reward.type === 'AVATAR_FRAME'))) {
        this.equippedState.set(true);
      }
    } catch {
      this.hasUnequippedCosmeticHint = false;
    }
  }

  private async relocateCurrent(): Promise<void> {
    const step = this.currentStep();
    if (!step) {
      return;
    }
    await this.locateStep(step);
  }

  private async showStep(index: number): Promise<void> {
    const step = this.steps[index];
    if (!step) {
      return;
    }
    // Soft resolve: keep prior spotlight/card until the next target is ready (smoother hops).
    this.resolvingState.set(true);

    if (step.openSidenav) {
      this.sidenavOpener?.();
    }

    // Seed before navigating so Campaigns' initial load includes the dummy.
    if (step.id === 'campaigns') {
      await this.ensureTourDummyCampaign();
    }
    if (step.id === 'vault') {
      await this.ensureTourLootBox();
    }
    if (step.id === 'equip') {
      await this.ensureTourCosmetics();
    }

    const currentUrl = this.router.url.split('?')[0];
    const needsNav =
      currentUrl !== step.route && !currentUrl.startsWith(step.route + '/');
    if (needsNav) {
      await this.router.navigateByUrl(step.route);
      await this.waitForNavigationSettled();
      // Let the new view paint before measuring targets (avoids hard jump).
      await delay(160);
    } else {
      await delay(80);
    }

    await this.locateStep(step);
    // Hold resolving long enough for CSS top/left to animate into place.
    await delay(40);
    this.resolvingState.set(false);
  }

  private async locateStep(step: ProductTourStep): Promise<void> {
    if (step.scrollTopFirst) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      const main = document.querySelector('main');
      if (main) {
        main.scrollTop = 0;
      }
      await delay(40);
    }

    if (!step.target) {
      this.targetRectState.set(null);
      this.cardAnchorRectState.set(null);
      return;
    }

    const fallbacks =
      step.id === 'tasks'
        ? ['tour-tasks-board']
        : step.id === 'campaigns'
          ? ['tour-campaign-dummy', 'tour-goals-grid']
          : step.id === 'vault'
            ? ['tour-vault-hero', 'tour-vault-page']
            : step.id === 'equip'
              ? ['tour-profile-hero']
              : step.id === 'calendar'
                ? ['tour-profile-inventory']
                : step.id === 'shields'
                  ? ['tour-profile-streak']
                  : step.id === 'seal'
                    ? ['tour-dashboard-progress', 'tour-welcome']
                    : [];

    await this.locateTarget(step.target, step.scrollBlock ?? 'nearest', fallbacks);

    if (step.cardAnchor) {
      const anchor = document.querySelector(
        `[data-tour="${step.cardAnchor}"]`
      ) as HTMLElement | null;
      this.cardAnchorRectState.set(anchor ? anchor.getBoundingClientRect() : null);
    } else {
      this.cardAnchorRectState.set(null);
    }
  }

  private waitForNavigationSettled(): Promise<void> {
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) {
          return;
        }
        settled = true;
        resolve();
      };
      const sub = this.router.events
        .pipe(filter((e) => e instanceof NavigationEnd))
        .subscribe(() => {
          sub.unsubscribe();
          setTimeout(done, 220);
        });
      setTimeout(() => {
        sub.unsubscribe();
        done();
      }, 800);
    });
  }

  /** Nudge scroll so the spotlight target sits below the top chrome (~88px gap). */
  private ensureSpotlightTopGap(el: HTMLElement): void {
    const minTop = 88;
    const rect = el.getBoundingClientRect();
    if (rect.top >= minTop) {
      return;
    }
    const delta = minTop - rect.top;
    this.nudgeScroll(-delta);
  }

  /** Nudge scroll so the spotlight target sits above the bottom chrome (~96px gap). */
  private ensureSpotlightBottomGap(el: HTMLElement): void {
    const minBottomPad = 96;
    const rect = el.getBoundingClientRect();
    const overflow = rect.bottom - (window.innerHeight - minBottomPad);
    if (overflow <= 0) {
      return;
    }
    this.nudgeScroll(overflow);
  }

  private nudgeScroll(deltaY: number): void {
    if (deltaY === 0) {
      return;
    }
    const main = document.querySelector('main');
    if (main instanceof HTMLElement && main.scrollHeight > main.clientHeight) {
      main.scrollTop = Math.max(0, main.scrollTop + deltaY);
    } else {
      window.scrollBy({ top: deltaY, left: 0, behavior: 'auto' });
    }
  }

  private async locateTarget(
    attr: string,
    scrollBlock: ScrollLogicalPosition = 'nearest',
    fallbackAttrs: string[] = []
  ): Promise<void> {
    const token = ++this.locateToken;
    const attrs = [attr, ...fallbackAttrs];
    const maxAttempts = 45;

    for (let i = 0; i < maxAttempts; i++) {
      if (token !== this.locateToken || !this.activeState()) {
        return;
      }
      for (const name of attrs) {
        const el = document.querySelector(
          `[data-tour="${name}"]`
        ) as HTMLElement | null;
        if (!el) {
          continue;
        }
        const probe = el.getBoundingClientRect();
        if (probe.width < 24 || probe.height < 24) {
          continue;
        }
        el.scrollIntoView({
          block: scrollBlock,
          inline: 'nearest',
          behavior: 'auto',
        });
        await delay(100);
        if (token !== this.locateToken) {
          return;
        }
        // Keep gaps from top/bottom chrome — avoid flush spotlights.
        this.ensureSpotlightTopGap(el);
        this.ensureSpotlightBottomGap(el);
        await delay(40);
        if (token !== this.locateToken) {
          return;
        }
        this.targetRectState.set(el.getBoundingClientRect());
        return;
      }
      await delay(60);
    }

    if (token === this.locateToken) {
      this.targetRectState.set(null);
    }
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
