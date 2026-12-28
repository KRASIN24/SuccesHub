# SuccessHub

A full-stack **portfolio MVP** that turns everyday productivity into a daily game loop without FOMO.
Schedule real work, complete it, and the system responds with XP, streaks, boss damage, achievements, and earn-only loot. Campaigns are fought as **bosses**; cosmetics and shields come from rewards you earn, not from a store.

---

## Why this project

Most “gamified todo” demos stop at a points counter. SuccessHub is built around a complete daily loop:

1. **Arrive** — the dashboard shows your level, streak, and today's focus.
2. **Commit** — schedule tasks; the XP preview makes the value of planned work visible.
3. **Execute** — complete work to earn XP, deal optional boss damage, and unlock rewards.
4. **Collect** — achievements and loot remain pending until you claim or open them.
5. **Close the Cycle** — finish the day with a deliberate closing moment.

The closing action is optional for streak integrity: the system settles streak state through lazy day-close on the next visit. The design aims for *anticipation toward closure*, not fear of missing a button.

---

## Demo

Recorded from the running application. Each clip shows one product loop.

### First-login tutorial

New accounts get a guided spotlight tour of the daily loop: complete a starter quest, defeat the training dummy in Campaigns, open the Welcome Gift in the Vault, equip a cosmetic, and seal the day. Skip it at any time, or replay it from **Settings → Start tutorial**.

![First-login tutorial](docs/images/tutorial.gif)

Developer guide: [tour lifecycle, step contract, Welcome Gift, and troubleshooting](docs/product-tour.md).

### The daily ritual

Complete a scheduled task, watch XP and daily progress update, then close the Cycle.

![Daily ritual: task completion, XP progress, and Cycle closure](docs/images/loop-daily-ritual.gif)

### Campaign progression

Complete a task linked to a campaign, see the damage feedback, then inspect the boss's reduced HP.

![Campaign progression: linked task completion and boss damage](docs/images/loop-boss-damage.gif)

### The Vault and equipment

Open an earned reward, reveal the item, and equip a title or frame on your Profile.

![The Vault: open a reward and equip its cosmetic](docs/images/vault.gif)

### Achievement unlocked

Complete the action that satisfies an achievement condition and see the unlock feedback.

![Achievement unlocked](docs/images/loop-achievement-unlocked.gif)

### Beyond the core loop

**Settings** — edit your display name, switch language, toggle sound effects and other preferences, manage your account (email, password, 2FA), and replay the tutorial.

![Settings](docs/images/settings.gif)

**Dev panel** — a draggable dock for QA and demos: adjust streaks, summon loot caches, shift the virtual day, grant XP and items, and set up campaign scenarios. It only exists in the `dev` profile; with `prod` it renders nothing and its APIs return 403.

![Dev panel](docs/images/dev-panel.gif)

---

## Architecture

| **Layer** | **Choice** | **Why it matters for a portfolio** |
| --------- | ---------- | ---------------------------------- |
| API | Java 21 · Spring Boot 3 · JPA · **Liquibase** | Versioned schema and controlled database changes |
| Auth | **Keycloak** OIDC + Spring Security **BFF** | Tokens stay server-side; the browser uses an `HttpOnly` session and CSRF protection |
| UI | Angular 18 (standalone) · Tailwind | Lazy routes, shared profile signals, and celebration overlays |
| DB | PostgreSQL 16 | Persistent streak days, loot, and XP events |
| Infra | Docker Compose | Postgres + Keycloak + Adminer + Mailpit with one command |
| CI | GitHub Actions on PRs to `master` | Backend tests + frontend build/test; no CD yet |

```text
┌─────────────────────┐
│  Angular (:4200)    │  cookie session + XSRF header
└──────────┬──────────┘
           │ /api , /oauth2 , /login , /logout  (dev proxy)
           ▼
┌─────────────────────┐         ┌──────────────────┐
│ Spring Boot (:8082) │──OIDC──►│ Keycloak (:8080) │
│ BFF + domain API    │         └──────────────────┘
└──────────┬──────────┘
           ▼
┌─────────────────────┐
│ PostgreSQL (:5432)  │  Liquibase on startup
└─────────────────────┘
```

**Auth model:** the SPA never holds access tokens in `localStorage`. Spring is the OAuth2 client; after login the browser only sees the session cookie. This is a deliberate BFF choice.

### Engineering highlights

| **Decision** | **Why** |
| ------------ | ------- |
| **BFF + session cookie** | Avoids SPA token storage; the cookie-based API is CSRF-aware |
| **Keycloak** | Real OIDC identity provider instead of an in-memory user store |
| **Liquibase** | Versioned schema history; avoids `ddl-auto=update` drift |
| **Modular monolith** | One deployable with clear package boundaries, without unnecessary microservices |
| **GamificationEngine** | Central orchestrator for XP, boss damage, achievements, and loot on task completion |
| **Lazy streak close** | Streak integrity is settled on the next dashboard load; it does not depend on clicking the daily close action |
| **Earn-only loot** | Rewards come from gameplay milestones and achievements, not a real-money store |
| **CI on PRs** | Backend tests and Angular build/test provide a quality gate before merge |

---

## Product surface

| **Area** | **Route** | **What it covers** |
| -------- | --------- | ------------------ |
| Dashboard | `/dashboard` | Daily ritual, streak, XP, and today's focus |
| Tasks | `/tasks` | Task management, scheduling, and XP preview |
| Campaigns | `/goals` | Campaign goals, boss progression, and linked tasks |
| Achievements | `/achievements` | Unlocks and milestones earned through gameplay |
| The Vault | `/loot-boxes` | Earned rewards, opening, and inventory |
| Profile | `/profile` | Titles, frames, streak calendar, and shield reserve |
| Settings | `/settings` | Preferences and configuration |

### How rewards work

- Completing an XP-enabled task is processed by `GamificationEngine` (XP formula, daily cap, streak bonus, optional variable bonus, and weekly-challenge bonus).
- Tasks linked to a campaign deal boss damage (`difficulty × bossDamageFactor`).
- Streaks settle through lazy close on `GET /api/gamification/daily`; forgetting to close the Cycle manually does not break streak integrity.
- Loot is earn-only (milestones, achievements, and weekly reset). Opening a reward adds items such as shields, boosts, titles, and frames to inventory.

Swagger (dev profile): [http://localhost:8082/swagger-ui/index.html](http://localhost:8082/swagger-ui/index.html)

---

## Quick start

**Prerequisites:** Docker Desktop · JDK 21 · Node.js 20+

```bash
# 1) Infrastructure (Postgres + Keycloak + Adminer + Mailpit)
cd docker
docker compose up -d --wait
cd ..

# 2) API — profile `dev`, http://localhost:8082
.\mvnw.cmd spring-boot:run

# 3) UI — http://localhost:4200
cd frontend
npm install
npm start
```

1. Open [http://localhost:4200](http://localhost:4200/).
2. Sign in with Keycloak seed user **`SEED_USER_USERNAME` / `SEED_USER_PASSWORD`** from your `docker/.env`
3. You land on the dashboard after the OAuth redirect.

| **Service** | **Port / URL** |
| ----------- | -------------- |
| Angular | [http://localhost:4200](http://localhost:4200/) |
| Spring Boot | [http://localhost:8082](http://localhost:8082/) |
| Swagger (`dev` only) | [http://localhost:8082/swagger-ui/index.html](http://localhost:8082/swagger-ui/index.html) |
| Keycloak | [http://localhost:8080](http://localhost:8080/) |
| Adminer | [http://localhost:8081](http://localhost:8081/) |
| Mailpit (local SMTP catcher) | [http://localhost:8025](http://localhost:8025/) (SMTP on `localhost:1025`) |
| Postgres | `localhost:5432` |

**Mail (local):** Spring and Keycloak send to Mailpit (no real inbox). Open http://localhost:8025 to inspect branded HTML:

| Source | When | Template / theme |
|--------|------|------------------|
| Spring | First profile create | `mail/welcome` |
| Spring | Achievement unlocked | `mail/achievement` |
| Spring | Campaign defeated | `mail/campaign-defeated` |
| Spring | Streak milestone | `mail/streak-milestone` |
| Keycloak | Forgot password | `successhub` email theme |

Dark shell + gold accent matches the login theme. Milestone mails reuse `GameNotificationEvent` (skip loot / task reminders) and respect Settings in-app vs email toggles; password-reset and welcome mails always send. Spring mails are enqueued into `successhub.mail_outbox` (PENDING → SENT / FAILED with retries); a scheduler delivers them so request threads never wait on SMTP. Inspect status in Adminer, e.g. `SELECT status, count(*) FROM successhub.mail_outbox GROUP BY 1`. If the realm already existed before Mailpit or the email theme, set Realm Settings → Email (host `mailpit`, port `1025`, from `noreply@successhub.local`, auth/SSL off) and Themes → Email theme = `successhub`, or re-import with `docker compose down -v`.

### IntelliJ

Shared Run/Debug configurations live in [`.run/`](https://github.com/KRASIN24/SuccesHub/blob/master/.run): `Full Stack` (host), **Start Full Stack (Docker)**, infrastructure start/stop, Spring `dev`/`prod`, and Angular.

### Useful commands

```bash
# Wipe the Docker Postgres volume and re-apply Liquibase on next boot
cd docker
docker compose down -v
docker compose up -d --wait

# Run the same checks as CI
.\mvnw.cmd test
cd frontend
npm ci
npm run build
npm run test:ci
```

Spring profiles: **`dev`** (default — Swagger on, loot dev grants on) · **`prod`** (quieter, no dev grants, Swagger off).

### Optional: everything in Docker

Day-to-day development uses Docker for infrastructure and host JDK/Node for the applications. To smoke-test the packaged images instead:

```bash
cd docker
docker compose --profile app up -d --build
```

Then open [http://localhost:4200](http://localhost:4200/) (nginx SPA + proxied API). Do not run host `ng serve` / Spring and the Compose `frontend` / `backend` services at the same time; they will compete for ports.

### Non-local hosts (environment overrides)

No code edits are required — set `SUCCESSHUB_*` (and usually `SPRING_PROFILES_ACTIVE=prod`). Important variables:

| **Variable** | **Local default**                                  | **Purpose** |
| ------------ |----------------------------------------------------| ----------- |
| `SUCCESSHUB_FRONTEND_URL` | `http://localhost:4200/`                           | Post-login / logout SPA URL |
| `SUCCESSHUB_CORS_ORIGINS` | `http://localhost:4200,…`                          | Allowed CORS origins |
| `SUCCESSHUB_OAUTH_REDIRECT_URI` | `http://localhost:4200/login/oauth2/code/keycloak` | Must match the Keycloak client |
| `SUCCESSHUB_OAUTH_CLIENT_SECRET` | `changeme`                                         | Replace outside the local demo |
| `SUCCESSHUB_DB_*` | localhost Postgres                                 | JDBC URL / username / password |
| `SUCCESSHUB_MAIL_HOST` | `localhost` (`mailpit` in Compose)                 | SMTP host |
| `SUCCESSHUB_MAIL_PORT` | `1025`                                             | SMTP port |
| `SUCCESSHUB_MAIL_USER` / `SUCCESSHUB_MAIL_PASSWORD` | empty                                              | SMTP credentials (real provider only) |
| `SUCCESSHUB_MAIL_SMTP_AUTH` / `SUCCESSHUB_MAIL_STARTTLS` | `true`                                             | Set both to `true` for a real SMTP provider (usually port 587) |

### Mail in local dev

Outgoing mail goes to Mailpit by default, so nothing is sent to real addresses. Open [http://localhost:8025](http://localhost:8025/) to read every message the app sends. To test a real provider, set the `SUCCESSHUB_MAIL_*` variables in `docker/.env` (Compose) or in your IntelliJ run configuration (host).

---

## Repo map

| **Path** | **Contents** |
| -------- | ------------ |
| `src/main/java/...` | Spring Boot API, gamification domain, BFF security |
| `src/main/resources/db/changelog/` | Liquibase migrations |
| `frontend/` | Angular SPA |
| `docker/` | Compose for Postgres / Keycloak / Adminer / Mailpit (+ optional `app` profile) |
| `docs/` | Technical guides and README demo GIFs |
| `docs/images/` | README demo GIFs |
| `.run/` | IntelliJ shared run configurations |
| `.github/workflows/` | PR CI |

---

## License

Private portfolio project — all rights reserved unless otherwise noted.
