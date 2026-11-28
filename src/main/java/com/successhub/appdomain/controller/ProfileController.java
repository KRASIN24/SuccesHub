package com.successhub.appdomain.controller;

import com.successhub.appdomain.dto.ProfileDto;
import com.successhub.appdomain.dto.UpdateDisplayNameRequest;
import com.successhub.appdomain.dto.UpdatePreferencesRequest;
import com.successhub.appdomain.service.UserProfileService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST API for the dashboard hero: user level, XP bar, streak, and global rank.
 * Auto-creates a profile row on first access for a new user.
 */
@Tag(name = "Profile", description = "User profile, XP, and leveling")
@RestController
@RequestMapping("/api/profile")
@RequiredArgsConstructor
public class ProfileController {

    private final UserProfileService userProfileService;

    /**
     * Returns the authenticated user's profile, creating one if needed.
     */
    @Operation(summary = "Get user profile", description = "Returns level, current XP, next-level threshold, streak, and rank for the logged-in user.")
    @ApiResponse(responseCode = "200", description = "Profile returned")
    @ApiResponse(responseCode = "401", description = "Not authenticated")
    @GetMapping
    public ResponseEntity<ProfileDto> getProfile(@AuthenticationPrincipal OidcUser principal) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        String displayName = principal.getPreferredUsername() != null
                ? principal.getPreferredUsername()
                : principal.getFullName();
        if (displayName == null) {
            displayName = "User";
        }
        ProfileDto dto = userProfileService.getOrCreateProfile(
                principal.getSubject(), displayName, principal.getEmail());
        return ResponseEntity.ok(dto);
    }

    /**
     * Updates the authenticated user's in-app display name.
     */
    @Operation(
            summary = "Update display name",
            description = "Sets a custom display name for the logged-in user. Keycloak sync will not overwrite it on future logins."
    )
    @ApiResponse(responseCode = "200", description = "Display name updated")
    @ApiResponse(responseCode = "400", description = "Validation failed")
    @ApiResponse(responseCode = "401", description = "Not authenticated")
    @PatchMapping("/display-name")
    public ResponseEntity<ProfileDto> updateDisplayName(
            @AuthenticationPrincipal OidcUser principal,
            @Valid @RequestBody UpdateDisplayNameRequest request) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        ProfileDto dto = userProfileService.updateDisplayName(
                principal.getSubject(),
                request.displayName().trim());
        return ResponseEntity.ok(dto);
    }

    /**
     * Updates UI theme, locale, notification, and product-tour preferences for the authenticated user.
     */
    @Operation(
            summary = "Update UI preferences",
            description = "Persists theme, locale, in-app / email notification master switches, and tutorialCompleted "
                    + "(first-login product tour). Null fields are left unchanged. Password-reset and welcome mails are not controlled here."
    )
    @ApiResponse(responseCode = "200", description = "Preferences updated")
    @ApiResponse(responseCode = "400", description = "Invalid locale or body")
    @ApiResponse(responseCode = "401", description = "Not authenticated")
    @PatchMapping("/preferences")
    public ResponseEntity<ProfileDto> updatePreferences(
            @AuthenticationPrincipal OidcUser principal,
            @RequestBody UpdatePreferencesRequest request) {
        if (principal == null) {
            return ResponseEntity.status(401).build();
        }
        ProfileDto dto = userProfileService.updatePreferences(principal.getSubject(), request);
        return ResponseEntity.ok(dto);
    }
}
