package com.successhub.appdomain.dto;

/**
 * Request body for updating UI, notification, and tour preferences on the profile.
 * Null fields are left unchanged.
 */
public record UpdatePreferencesRequest(
        Boolean darkTheme,
        String locale,
        Boolean notifyInApp,
        Boolean emailNotifications,
        Boolean tutorialCompleted
) {}
