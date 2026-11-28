package com.successhub.appdomain.dto;

/**
 * Dashboard profile snapshot including UI theme, locale, notification, and tour preferences.
 */
public record ProfileDto(
        String keycloakId,
        String displayName,
        int level,
        int currentXp,
        int nextLevelXp,
        int currentStreak,
        int globalRank,
        boolean darkTheme,
        String locale,
        boolean notifyInApp,
        boolean emailNotifications,
        boolean tutorialCompleted,
        /** True after the one-time tour Welcome Gift has been granted. */
        boolean welcomeGiftClaimed
) {}
