package com.successhub.coreinfra.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;
import java.util.Locale;

/**
 * Persists SPA theme/locale bridge prefs as cookies on the OAuth entry response.
 *
 * <p>Keycloak strips custom query params (e.g. {@code sh_theme}) when it redirects
 * from {@code /protocol/openid-connect/auth} to {@code /login-actions/*}, so the
 * login theme JS never sees them. Setting the cookies here — before the 302 to
 * Keycloak — lets {@code theme-bridge.js} read {@code successhub_theme} on the
 * login page (same host {@code localhost}, any port).
 */
public class BridgePrefsCookieFilter extends OncePerRequestFilter {

    private static final Duration MAX_AGE = Duration.ofDays(365);

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {
        String path = request.getRequestURI();
        if (path != null && path.startsWith("/oauth2/authorization")) {
            applyThemeCookie(request, response);
            applyLocaleCookies(request, response);
        }
        filterChain.doFilter(request, response);
    }

    private void applyThemeCookie(HttpServletRequest request, HttpServletResponse response) {
        String theme = request.getParameter("sh_theme");
        if (theme == null) {
            return;
        }
        String value = theme.trim().toLowerCase(Locale.ROOT);
        if ("light".equals(value) || "dark".equals(value)) {
            addCookie(response, "successhub_theme", value);
        }
    }

    private void applyLocaleCookies(HttpServletRequest request, HttpServletResponse response) {
        String uiLocales = firstNonBlank(
                request.getParameter("ui_locales"),
                request.getParameter("kc_locale"));
        if (uiLocales == null) {
            return;
        }
        boolean polish = uiLocales.trim().toLowerCase(Locale.ROOT).startsWith("pl");
        addCookie(response, "successhub_locale", polish ? "pl-PL" : "en-US");
        addCookie(response, "KEYCLOAK_LOCALE", polish ? "pl" : "en");
    }

    private static String firstNonBlank(String first, String second) {
        if (first != null && !first.isBlank()) {
            return first;
        }
        return (second != null && !second.isBlank()) ? second : null;
    }

    private static void addCookie(HttpServletResponse response, String name, String value) {
        ResponseCookie cookie = ResponseCookie.from(name, value)
                .path("/")
                .httpOnly(false)
                .secure(false)
                .sameSite("Lax")
                .maxAge(MAX_AGE)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }
}
