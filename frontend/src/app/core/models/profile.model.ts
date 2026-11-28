export interface UserProfile {
  keycloakId: string;
  displayName: string;
  level: number;
  currentXp: number;
  nextLevelXp: number;
  currentStreak: number;
  globalRank: number;
  darkTheme: boolean;
  locale: string;
  notifyInApp: boolean;
  emailNotifications: boolean;
  /** When false, the product tour auto-starts once after login. */
  tutorialCompleted: boolean;
  /** True after the one-time tour Welcome Gift has been granted. */
  welcomeGiftClaimed?: boolean;
}
