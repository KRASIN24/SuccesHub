# First-login product tour and Welcome Gift

## Purpose

The product tour introduces the daily loop by making the player perform it: create and complete a starter task, defeat a training campaign, open a fixed Welcome Gift, equip a cosmetic, and review the daily-close controls.

The feature spans:

- an Angular spotlight overlay and route orchestrator;
- seeded starter task and campaign records;
- profile flags persisted by Spring and Liquibase;
- a one-time, server-owned Welcome Gift.

## Lifecycle and state

`GET /api/profile` returns two independent flags:

| Flag | Owner | Meaning |
|---|---|---|
| `tutorialCompleted` | Client may update through `PATCH /api/profile/preferences` | `false` allows one auto-start attempt after profile hydration. Skip, Escape, and Finish set it to `true`. |
| `welcomeGiftClaimed` | Server only | `true` means the Welcome Gift box has already been minted. Opening the box is not required. |

New profiles default both flags to `false`. The `tutorial_completed` migration backfills existing profiles to `true`, so existing users replay from **Settings → Start tutorial** instead of being interrupted after deployment.

Tour position and interactive progress are held in Angular memory. Refreshing or opening another tab starts a separate client instance; only the two profile flags are shared through the server.

Completion is best-effort: the overlay closes before the preferences request finishes, and the client does not retry a failed request. If the PATCH fails, a later page load can auto-start the tour again.

## Step contract

`ProductTourService` defines the ordered route and `data-tour` target for every step:

| Step | Route | Target | Gate |
|---|---|---|---|
| Welcome | `/dashboard` | centered card | none |
| Navigation | `/dashboard` | `tour-sidebar` | none |
| Progress | `/dashboard` | `tour-dashboard-progress` | none |
| Missions | `/dashboard` | `tour-dashboard-missions` | none |
| Starter quest | `/tasks` | `tour-starter-quest` | complete the seeded task |
| Training dummy | `/campaigns` | `tour-campaign-strike` | defeat the seeded campaign |
| Welcome Gift | `/vault` | `tour-loot-open` | open a pending box |
| Equipment | `/profile` | `tour-profile-inventory` | equip a cosmetic when one is available |
| Calendar | `/profile` | `tour-profile-streak` | none |
| Shields and boosts | `/profile` | `tour-profile-shields-boosts` | none |
| Seal the day | `/dashboard` | `tour-dashboard-seal-day` | none |
| Replay location | `/dashboard` | `tour-nav-settings` | Finish |

The task, campaign, Vault, and equipment steps let pointer events reach the highlighted control. Vault and equipment also lock page scrolling. Missing API data can release the corresponding gate so the player is not trapped. A missing DOM target only changes the visual to a fallback target or centered card; it does not release a gate whose seeded record still exists.

The `data-tour` values are an internal UI contract. Renaming or conditionally removing one requires updating `PRODUCT_TOUR_STEPS` and exercising the affected viewport.

## Seeded walkthrough data

Starting or replaying the tour runs idempotent, best-effort setup:

1. Reuse an XP-enabled task category; otherwise reuse the first category. Create `Starter` with tag `TOUR` only when the account has no categories.
2. Reuse `Starter quest`, preferring an already completed copy on replay. A new task has difficulty `5`, stores `xpReward: 40` for the preview, and is scheduled for today; actual awarded XP is calculated by the gamification engine.
3. Reuse or create `Tour Training Dummy` with `10` health and `0` campaign XP.
4. Attach an incomplete starter task to the dummy only when the task is not already linked to another campaign.
5. Reuse a pending `WELCOME_GIFT` box when one exists.

The exact dummy name is also the backend discriminator in `BossDamageServiceImpl`. Changing it on only one side makes the dummy grant a normal campaign chest instead of the Welcome Gift.

The category fallback matters: a starter task placed in a category with XP disabled uses the non-reward completion path. For a reliable first-run walkthrough, keep at least one XP-enabled category.

## Welcome Gift

Completing the training dummy calls `LootBoxService.grantWelcomeGift`. Within one transaction the backend creates a pending `IRON_CHEST`, marks `welcomeGiftClaimed = true`, and publishes the normal loot notification. Repeated sequential calls return no new box. The check-and-create path does not lock the profile or enforce a unique database constraint, so callers must not issue concurrent grants for the same user.

Unlike ordinary boxes, opening a `WELCOME_GIFT` does not roll random rewards. It grants exactly:

- `TITLE_NEWBIE`;
- `FRAME_BRONZE_CIRCUIT`;
- `SURGE_TOKEN`.

Reopening an already opened box returns its stored contents. The one-time title and frame inventory entries are not duplicated.

The replay path does not reset either profile flag. It reuses the completed starter task and defeated dummy, keeps campaign XP at zero, and cannot mint another Welcome Gift.

## API examples

Inspect onboarding state (response excerpt):

```http
GET /api/profile

{
  "tutorialCompleted": false,
  "welcomeGiftClaimed": false
}
```

Mark the tour complete:

```http
PATCH /api/profile/preferences
Content-Type: application/json

{
  "tutorialCompleted": true
}
```

Browser writes require the authenticated BFF session and CSRF header. `welcomeGiftClaimed` is intentionally absent from the preferences request.

## Failure behavior and pitfalls

| Symptom | Cause and resolution |
|---|---|
| Tour returns after Skip or Finish | The best-effort preferences PATCH failed. Check the request and retry after the session and CSRF token are healthy. |
| Existing account does not auto-start | Expected migration behavior. Use **Settings → Start tutorial**. |
| Starter completion does not unlock the next step | Confirm its category grants XP and the starter was not already linked to another campaign. The non-XP completion path does not notify the tour service, and an existing link prevents attachment to the dummy. |
| Vault step highlights an unrelated box | When no pending Welcome Gift is found, the tour falls back to the first pending box. Open or clear older pending loot, then replay. |
| Equipment step is informational | No unequipped cosmetic was available and development grants were disabled or failed. The step deliberately remains skippable. |
| User skipped before receiving the gift | Skip marks only the tutorial complete. Defeating `Tour Training Dummy` later still grants the one-time box. |
| Two tabs show the tour | Tour progress and the per-page auto-start guard are in memory. Complete or skip in each open tab, then refresh. |

Opening any box while the Vault step is active satisfies its client-side gate. The one-time reward remains protected by the server flag, not by the overlay.

## Code map

- Tour state and seeding: `frontend/src/app/shared/components/product-tour/product-tour.service.ts`
- Overlay and keyboard behavior: `frontend/src/app/shared/components/product-tour/product-tour-overlay.component.ts`
- Profile hydration: `frontend/src/app/core/services/profile.service.ts`
- Task completion hook: `frontend/src/app/core/services/task.service.ts`
- Campaign reward hook: `src/main/java/com/successhub/appdomain/service/impl/BossDamageServiceImpl.java`
- Gift grant and fixed contents: `src/main/java/com/successhub/appdomain/service/impl/LootBoxServiceImpl.java`
- Profile API: `src/main/java/com/successhub/appdomain/controller/ProfileController.java`
- Schema flags: `2026-11-24-01-user-profile-tutorial-completed.xml` and `2026-11-24-02-user-profile-welcome-gift-claimed.xml`
- Localized copy: `frontend/src/assets/i18n/en-US.json` and `frontend/src/assets/i18n/pl-PL.json`

## Verification

Automated coverage currently verifies the profile preference update and the training-dummy reward branch:

```powershell
.\mvnw.cmd -Dtest=UserProfileServiceImplPreferencesTest,BossDamageServiceImplTest test
```

There is no focused unit or end-to-end suite for `ProductTourService`, the overlay, or the Welcome Gift grant/open/idempotency lifecycle. Before merging changes to this workflow, manually verify:

1. A new profile auto-starts once.
2. The four interactive gates block and then advance.
3. Skip and Escape persist completion.
4. Settings replay creates no second task reward, campaign XP, or gift.
5. An existing migrated profile starts only from Settings.
6. English and Polish copy render at desktop and mobile widths.
