import { Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { forkJoin } from 'rxjs';
import { GamificationService } from '../../core/services/gamification.service';
import { LootAudioService } from '../../core/services/loot-audio.service';
import { LootPendingService } from '../../core/services/loot-pending.service';
import { DevToolsService } from '../../core/services/dev-tools.service';
import { ProductTourService } from '../../shared/components/product-tour/product-tour.service';
import { BoxType, LootBox, RewardItem } from '../../core/models/gamification.model';
import { LoadingSkeletonComponent } from '../../shared/components/loading-skeleton/loading-skeleton.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import {
  AnimatedLootChestComponent,
  LootChestVariant,
} from './animated-loot-chest/animated-loot-chest.component';
import { RevealCardComponent } from './reveal-card/reveal-card.component';
import { DevToolsChipComponent } from '../../shared/components/dev-tools/dev-tools-chip.component';
import { GlitchButtonComponent } from '../../shared/components/glitch-button/glitch-button.component';
import { CountBadgeComponent } from '../../shared/components/count-badge/count-badge.component';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { TranslateService } from '../../core/i18n/translate.service';
import { RewardLabelPipe } from '../../core/i18n/reward-label.pipe';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';

type Phase = 'idle' | 'charging' | 'revealing';
type GlowTier = 'default' | 'silver' | 'gold';
type Rarity = 'COMMON' | 'RARE' | 'LEGENDARY';
type Category = 'UTILITY' | 'TITLE' | 'AVATAR_FRAME';

interface RecentHistoryEntry {
  entryId: string;
  item: RewardItem;
  boxName: string;
  pulledAt: number;
}

interface RewardTier {
  name: string;
  description: string[];
  tierLabel: string;
  progress: number;
  accent: string;
  softAccent: string;
  icon: string;
  cardBorder: string;
  cardOverlay: string;
  gradientFrom: string;
  gradientTo: string;
  iconBorder: string;
  glow: string;
  shape: 'circle' | 'rounded';
}

const LOOT_ART: Record<string, string> = {
  ARCANE_ORB: 'loot/glowing_orb.png',
  IRON_CHEST: 'loot/treasure_chest.png',
  SOVEREIGN_VAULT: 'loot/divine_vault.png',
};

const RECENT_HISTORY_MAX = 8;
const HISTORY_BOX_LIMIT = 3;

const TIER_TEMPLATES: Omit<RewardTier, 'name' | 'description' | 'tierLabel'>[] = [
  {
    progress: 100,
    accent: '#d4d4d4',
    softAccent: '#737373',
    icon: LOOT_ART['ARCANE_ORB'],
    cardBorder: 'rgba(255,255,255,0.05)',
    cardOverlay: 'transparent',
    gradientFrom: 'rgba(212,212,212,0.2)',
    gradientTo: 'rgba(115,115,115,0.1)',
    iconBorder: 'rgba(163,163,163,0.3)',
    glow: 'rgba(245,245,245,0.1)',
    shape: 'circle',
  },
  {
    progress: 66.67,
    accent: '#f5be42',
    softAccent: '#f5be42',
    icon: LOOT_ART['IRON_CHEST'],
    cardBorder: 'rgba(245,190,66,0.2)',
    cardOverlay: 'rgba(245,190,66,0.05)',
    gradientFrom: 'rgba(245,190,66,0.2)',
    gradientTo: 'rgba(231,194,104,0.1)',
    iconBorder: 'rgba(245,190,66,0.4)',
    glow: 'rgba(245,190,66,0.2)',
    shape: 'rounded',
  },
  {
    progress: 25,
    accent: '#ffb2b7',
    softAccent: '#ffb2b7',
    icon: LOOT_ART['SOVEREIGN_VAULT'],
    cardBorder: 'rgba(255,178,183,0.3)',
    cardOverlay: 'rgba(255,178,183,0.1)',
    gradientFrom: 'rgba(93,0,24,1)',
    gradientTo: 'rgba(135,35,52,1)',
    iconBorder: 'rgba(255,178,183,0.5)',
    glow: 'rgba(255,178,183,0.4)',
    shape: 'circle',
  },
];

const TIER_I18N = [
  { labelKey: 'loot.tierCommon', descKey: 'loot.tierDescCommon' },
  { labelKey: 'loot.tierRare', descKey: 'loot.tierDescRare' },
  { labelKey: 'loot.tierEpic', descKey: 'loot.tierDescEpic' },
] as const;

@Component({
  selector: 'app-loot-boxes',
  standalone: true,
  imports: [
    CommonModule,
    LoadingSkeletonComponent,
    ErrorStateComponent,
    AnimatedLootChestComponent,
    RevealCardComponent,
    DevToolsChipComponent,
    GlitchButtonComponent,
    CountBadgeComponent,
    TranslatePipe,
    RewardLabelPipe,
    PageHeaderComponent,
  ],
  templateUrl: './loot-boxes.component.html',
  styleUrl: './loot-boxes.component.scss',
})
export class LootBoxesComponent implements OnInit {
  private readonly gamification = inject(GamificationService);
  private readonly lootAudio = inject(LootAudioService);
  private readonly lootPending = inject(LootPendingService);
  private readonly productTour = inject(ProductTourService);
  private readonly devTools = inject(DevToolsService);
  protected readonly i18n = inject(TranslateService);

  constructor() {
    effect(() => {
      const rev = this.devTools.dataRevision();
      untracked(() => {
        if (rev === 0 || this.loading() || this.phase() !== 'idle') {
          return;
        }
        this.softRefreshPending();
      });
    });
  }

  readonly navPrevIcon = 'chevron_left';
  readonly navNextIcon = 'chevron_right';
  readonly accentIcon = 'auto_awesome';

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);
  /** Index of the tier card currently playing the inspect pulse (null = none). */
  readonly inspectPulseIndex = signal<number | null>(null);
  private inspectPulseTimer: ReturnType<typeof setTimeout> | null = null;

  readonly boxTypes = signal<BoxType[]>([]);

  readonly selectedIndex = signal(0);

  readonly phase = signal<Phase>('idle');
  readonly activeBox = signal<BoxType | null>(null);
  readonly rolled = signal<RewardItem[]>([]);
  readonly glow = signal<GlowTier>('default');
  readonly flippedCount = signal(0);
  readonly allRevealed = computed(
    () => this.rolled().length > 0 && this.flippedCount() >= this.rolled().length
  );

  readonly selectedBox = computed<BoxType | null>(() => this.boxTypes()[this.selectedIndex()] ?? null);
  readonly selectedHeroImageUrl = computed(() => {
    const box = this.selectedBox();
    return box ? this.heroImageForBox(box) : LOOT_ART['IRON_CHEST'];
  });
  readonly chestSrc = computed(() => this.selectedHeroImageUrl());
  readonly activeBoxImageUrl = computed(() => {
    const box = this.activeBox();
    return box ? this.heroImageForBox(box) : '';
  });
  readonly selectedPendingCount = computed(() => {
    const box = this.selectedBox();
    return box ? this.pendingCount(box.id) : 0;
  });

  /** Recent pulls, newest first — loaded from server history. */
  readonly recentHistory = signal<RecentHistoryEntry[]>([]);

  readonly primaryLabel = computed(() => this.i18n.t('loot.openCache'));

  readonly ctaHint = computed(() => {
    const pending = this.selectedPendingCount();
    if (pending > 0) {
      return this.i18n.t('loot.cachesReady', { count: pending });
    }
    return this.i18n.t('loot.earnCaches');
  });

  readonly canOpen = computed(() => {
    if (this.busy() || this.phase() !== 'idle' || !this.selectedBox()) {
      return false;
    }
    return this.selectedPendingCount() > 0;
  });

  readonly heroChestClass = computed(() => this.chestClassForBox(this.selectedBox()));

  readonly activeChargingChestClass = computed(() => this.chestClassForBox(this.activeBox()));

  readonly chestVariant = computed<LootChestVariant>(() => {
    const id = this.selectedBox()?.id;
    if (id === 'IRON_CHEST') return 'sovereign';
    if (id === 'SOVEREIGN_VAULT') return 'vault';
    return 'iron';
  });

  readonly rewardTiers = computed<RewardTier[]>(() => {
    this.i18n.revision();
    return this.boxTypes().map((box, i) => {
      const template = TIER_TEMPLATES[Math.min(i, TIER_TEMPLATES.length - 1)];
      const keys = TIER_I18N[Math.min(i, TIER_I18N.length - 1)];
      return {
        name: this.boxLabel(box),
        description: [this.i18n.t(keys.descKey)],
        tierLabel: this.i18n.t(keys.labelKey),
        ...template,
      };
    });
  });

  boxLabel(box: BoxType): string {
    const key = `loot.boxes.${box.id}.name`;
    const translated = this.i18n.t(key);
    return translated === key ? box.name : translated;
  }

  boxBlurb(box: BoxType): string {
    const key = `loot.boxes.${box.id}.blurb`;
    const translated = this.i18n.t(key);
    return translated === key ? box.blurb : translated;
  }

  /**
   * Hero artwork per artifact tier.
   */
  heroImageForBox(box: BoxType): string {
    return LOOT_ART[box.id] ?? LOOT_ART['IRON_CHEST'];
  }

  private chestClassForBox(box: BoxType | null): string {
    if (!box) return '';
    switch (box.id) {
      case 'ARCANE_ORB':
        return 'hero__chest--orb';
      case 'IRON_CHEST':
        return 'hero__chest--sovereign';
      case 'SOVEREIGN_VAULT':
        return 'hero__chest--vault';
      default:
        return '';
    }
  }

  onCardRevealed(): void {
    this.flippedCount.update((n) => n + 1);
  }

  private beginOpening(box: BoxType, opened: LootBox): void {
    const contents = opened.contents;
    this.activeBox.set(box);
    this.rolled.set(contents);
    this.flippedCount.set(0);
    this.glow.set(this.glowTierFor(contents));
    this.prependRecentHistory(box, opened);
    this.phase.set('charging');
    this.busy.set(false);
    this.lootAudio.playChestOpen();
    setTimeout(() => {
      this.phase.set('revealing');
      this.lootAudio.playReveal(this.glow());
    }, 950);
  }

  ngOnInit(): void {
    this.load();
  }

  /** Quiet refresh after Dev Bubble summon / grant without resetting the hero. */
  private softRefreshPending(): void {
    forkJoin({
      pending: this.gamification.getPendingLootBoxes(),
      history: this.gamification.getLootBoxHistory(HISTORY_BOX_LIMIT),
    }).subscribe({
      next: ({ pending, history }) => {
        this.lootPending.pendingBoxes.set(pending);
        this.recentHistory.set(this.mapHistoryFromApi(history, this.boxTypes()));
      },
      error: () => undefined,
    });
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    forkJoin({
      types: this.gamification.getBoxTypes(),
      pending: this.gamification.getPendingLootBoxes(),
      history: this.gamification.getLootBoxHistory(HISTORY_BOX_LIMIT),
    }).subscribe({
      next: ({ types, pending, history }) => {
        this.boxTypes.set(types);
        this.lootPending.pendingBoxes.set(pending);
        this.recentHistory.set(this.mapHistoryFromApi(history, types));
        this.selectTourPendingTier(types, pending);
        this.loading.set(false);
        this.scrollPageToTop();
      },
      error: () => {
        this.error.set('Could not reach the vault. Try again.');
        this.loading.set(false);
      },
    });
  }

  // --- Carousel ---

  select(index: number): void {
    if (this.phase() !== 'idle') return;
    this.selectedIndex.set(index);
    this.scrollPageToTop();
  }

  /** Scroll the main app shell so the hero hex is back in view after tier pick. */
  private scrollPageToTop(): void {
    if (typeof document === 'undefined') return;
    document.querySelector('.app-main')?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private prependRecentHistory(box: BoxType, opened: LootBox): void {
    const pulledAt = opened.openedAt ? Date.parse(opened.openedAt) : Date.now();
    const entries: RecentHistoryEntry[] = opened.contents.map((item, i) => ({
      entryId: `${opened.id}-${i}-${item.key}`,
      item,
      boxName: this.boxLabel(box),
      pulledAt,
    }));
    const next = [...entries, ...this.recentHistory()].slice(0, RECENT_HISTORY_MAX);
    this.recentHistory.set(next);
  }

  private mapHistoryFromApi(boxes: LootBox[], boxTypes: BoxType[]): RecentHistoryEntry[] {
    const nameByType = new Map(boxTypes.map((b) => [b.id, this.boxLabel(b)]));
    const entries: RecentHistoryEntry[] = [];

    for (const box of boxes) {
      const boxName = nameByType.get(box.boxType) ?? box.boxType;
      const pulledAt = box.openedAt ? Date.parse(box.openedAt) : Date.parse(box.createdAt);
      box.contents.forEach((item, i) => {
        entries.push({
          entryId: `${box.id}-${i}-${item.key}`,
          item,
          boxName,
          pulledAt,
        });
      });
    }

    entries.sort((a, b) => b.pulledAt - a.pulledAt);
    return entries.slice(0, RECENT_HISTORY_MAX);
  }

  private refreshHistory(): void {
    this.gamification.getLootBoxHistory(HISTORY_BOX_LIMIT).subscribe({
      next: (history) => {
        this.recentHistory.set(this.mapHistoryFromApi(history, this.boxTypes()));
      },
    });
  }

  formatPulledAt(pulledAt: number): string {
    const diff = Date.now() - pulledAt;
    if (diff < 60_000) return 'Just now';
    if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
    if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
    return `${Math.floor(diff / 86_400_000)}d ago`;
  }

  next(): void {
    const n = this.boxTypes().length;
    if (!n || this.phase() !== 'idle') return;
    this.selectedIndex.update((i) => (i + 1) % n);
  }

  prev(): void {
    const n = this.boxTypes().length;
    if (!n || this.phase() !== 'idle') return;
    this.selectedIndex.update((i) => (i - 1 + n) % n);
  }

  onPrevChest(): void {
    this.prev();
  }

  onNextChest(): void {
    this.next();
  }

  /**
   * Star hex: scroll to Contents / drop rates and pulse the selected tier card.
   */
  onInspectTier(): void {
    if (this.phase() !== 'idle') return;
    const index = this.selectedIndex();
    if (typeof document === 'undefined') return;

    const card = document.querySelector(
      `.tier-card[data-tier-index="${index}"]`
    ) as HTMLElement | null;
    const target = card ?? (document.querySelector('.tiers') as HTMLElement | null);
    if (!target) return;

    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (this.inspectPulseTimer) {
      clearTimeout(this.inspectPulseTimer);
    }
    this.inspectPulseIndex.set(index);
    this.inspectPulseTimer = setTimeout(() => {
      this.inspectPulseIndex.set(null);
      this.inspectPulseTimer = null;
    }, 1600);
  }

  onOpenCache(): void {
    this.primaryAction();
  }

  /** Opens a held pending cache of the selected type. */
  primaryAction(): void {
    const box = this.selectedBox();
    if (!box) return;
    if (this.selectedPendingCount() > 0) {
      this.open(box);
    }
  }

  pendingCount(boxTypeId: string): number {
    return this.lootPending.pendingCountFor(boxTypeId);
  }

  pendingCountAt(index: number): number {
    const box = this.boxTypes()[index];
    return box ? this.pendingCount(box.id) : 0;
  }

  open(box: BoxType): void {
    if (this.busy() || this.phase() !== 'idle') return;
    const pending = this.lootPending.pendingBoxes().find((b) => b.boxType === box.id);
    if (!pending) return;

    this.busy.set(true);
    this.gamification.openLootBox(pending.id).subscribe({
      next: (opened) => {
        this.lootPending.removeOpened(pending.id);
        this.productTour.notifyVaultOpened(pending.id);
        this.beginOpening(box, opened);
      },
      error: () => {
        this.error.set('Could not open the box.');
        this.busy.set(false);
      },
    });
  }

  /** Pulsing OPEN CTA while the tour waits for a real open. */
  tourPulseOpen(): boolean {
    return this.productTour.pulseVaultOpen();
  }

  /** Prefer the tour-seeded pending tier so OPEN is enabled. */
  private selectTourPendingTier(
    types: BoxType[],
    pending: LootBox[]
  ): void {
    const preferred =
      this.productTour.tourBoxType() ||
      pending.find((b) => b.id === this.productTour.tourBoxId())?.boxType ||
      pending[0]?.boxType;
    if (!preferred) {
      return;
    }
    const idx = types.findIndex((t) => t.id === preferred);
    if (idx >= 0) {
      this.selectedIndex.set(idx);
    }
  }

  collect(): void {
    this.phase.set('idle');
    this.activeBox.set(null);
    this.rolled.set([]);
    this.flippedCount.set(0);
    this.glow.set('default');
    this.lootPending.refresh();
    this.refreshHistory();
  }

  categoryOf(reward: RewardItem): Category {
    switch (reward.type) {
      case 'TITLE':
        return 'TITLE';
      case 'FRAME':
        return 'AVATAR_FRAME';
      default:
        return 'UTILITY';
    }
  }

  categoryLabel(reward: RewardItem): string {
    switch (this.categoryOf(reward)) {
      case 'TITLE':
        return 'Title';
      case 'AVATAR_FRAME':
        return 'Avatar Frame';
      default:
        return 'Utility';
    }
  }

  /** Rarity modifier class for chips/thumbnails (recent drops preview). */
  rarityClass(rarity: string): string {
    switch (rarity) {
      case 'LEGENDARY':
        return 'is-legendary';
      case 'RARE':
        return 'is-rare';
      default:
        return 'is-common';
    }
  }

  weightPct(box: BoxType, rarity: Rarity): number {
    switch (rarity) {
      case 'RARE':
        return box.rareWeight;
      case 'LEGENDARY':
        return box.legendaryWeight;
      default:
        return box.commonWeight;
    }
  }

  private glowTierFor(items: RewardItem[]): GlowTier {
    if (items.some((i) => i.rarity === 'LEGENDARY')) return 'gold';
    if (items.some((i) => i.rarity === 'RARE')) return 'silver';
    return 'default';
  }

  // --- Reveal overlay styling ---

  revealEyebrowClass(): string {
    switch (this.glowRarity()) {
      case 'LEGENDARY':
        return 'reveal__eyebrow--legendary';
      case 'RARE':
        return 'reveal__eyebrow--rare';
      default:
        return 'reveal__eyebrow--common';
    }
  }

  glowClass(): string {
    switch (this.glow()) {
      case 'gold':
        return 'glow-gold';
      case 'silver':
        return 'glow-silver';
      default:
        return 'glow-default';
    }
  }

  glowHeadline(): string {
    switch (this.glow()) {
      case 'gold':
        return this.i18n.t('loot.legendaryPull');
      case 'silver':
        return this.i18n.t('loot.rareFind');
      default:
        return this.i18n.t('loot.yourHaul');
    }
  }

  glowRarity(): Rarity {
    switch (this.glow()) {
      case 'gold':
        return 'LEGENDARY';
      case 'silver':
        return 'RARE';
      default:
        return 'COMMON';
    }
  }
}
