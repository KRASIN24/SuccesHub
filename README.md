# SuccessHub

A full-stack **portfolio MVP** that turns everyday productivity into a daily game loop — without Snapchat-style FOMO.

You schedule real work, complete it, and the system responds the way games do: XP, streaks, boss HP, achievements, and earn-only loot. Goals are fought as **bosses**; cosmetics and shields come from loot you earned, never from a store.

> **Scope:** runnable local demo (Docker + Keycloak). This is intentionally **not** a production-hosted SaaS. Auth URLs, secrets, and Keycloak are local-dev posture.

---

## Why this project

Most “gamified todo” demos stop at a points counter. SuccessHub is built to show a **closed ritual**:

1. **Arrive** — dashboard shows level, streak, today’s missions  
2. **Commit** — schedule tasks; live XP preview builds anticipation  
3. **Execute** — complete work → XP, optional boss damage, celebrations  
4. **Collect** — achievements / loot stay pending until you open them  
5. **Seal** — optional “Seal the day” celebration; streak integrity does **not** depend on clicking it (lazy day-close on next visit)

Design bias: *anticipation toward closure* (rings, boss bars), not *fear of missing a streak button*.

---

## Demo

Large, standalone clips — same README pattern as [ClipboardManager.ahk](https://github.com/KRASIN24/ClipboardManager.ahk) and [AssetCraft](https://github.com/KRASIN24/AssetCraft): one heading, one short script, one full-width GIF.

Recording checklist & filenames: [README demo GIFs](https://app.notion.com/p/3e3b2614a9c081a39f96ee993b076a59). Prefer ~960px wide, muted, 8–20s. Broken images until the files exist mean “not recorded yet.”

### Daily hit

Complete a scheduled task on the dashboard → XP tick / daily progress moves.

![Daily hit](docs/images/loop-daily-hit.gif)

### Boss damage

Complete a task linked to a goal → boss damage toast → Goals HP bar drops.

![Boss damage](docs/images/loop-boss-damage.gif)

### Loot → equip

Open a pending Celestial Cache → reveal → equip a TITLE or FRAME on Profile → navbar / hero updates.

![Loot equip](docs/images/loop-loot-equip.gif)

### Seal the day

After a qualifying day → click **Seal the day** → UI flips to **Day sealed**.

![Seal the day](docs/images/loop-seal-day.gif)

---

## Architecture

| Layer | Choice | Why it matters for a portfolio |
|-------|--------|--------------------------------|
| API | Java 21 · Spring Boot 3 · JPA · **Liquibase** | Versioned schema, not `ddl-auto` spaghetti |
| Auth | **Keycloak** OIDC + Spring Security **BFF** | Tokens stay server-side; browser gets `HttpOnly` session + CSRF |
| UI | Angular 18 (standalone) · Tailwind | Lazy routes, shared profile signals, celebration overlays |
| DB | PostgreSQL 16 | Real persistence for streak days, loot, XP events |
| Infra | Docker Compose | Postgres + Keycloak + Adminer + Mailpit with one command |
| CI | GitHub Actions on PRs to `master` | Backend tests + frontend build/test — no CD yet |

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

**Auth model (important):** the SPA never holds access tokens in `localStorage`. Spring is the OAuth2 client; after login the browser only sees the session cookie. That is a deliberate BFF choice, not a missing JWT tutorial.

### Engineering highlights (talking points)

| Decision | Why |
|----------|-----|
| **BFF + session cookie** | Avoid SPA token storage; CSRF-aware cookie API matches browser apps |
| **Keycloak** | Real IdP (OIDC) instead of a toy in-memory user store |
| **Liquibase** | Schema history that survives wipe/rebuild; no `ddl-auto=update` drift |
| **Modular monolith** | One deployable with clear packages — not microservices theater for a solo MVP |
| **GamificationEngine** | Single orchestrator for XP / boss / achievements / loot on task complete |
| **Lazy streak close** | Streak integrity on next dashboard load — not “remember to click Close” |
| **Earn-only loot** | Variable reward without a real-money store |
| **CI on PRs** | Backend tests + Angular build/test — quality gate before merge |

Portfolio strategy (Notion): [SuccessHub hub](https://app.notion.com/p/SuccessHub-280b2614a9c080dba909f994fa874676).

---

## Product surface (MVP)

| Area | Route / entry | Behavior |
|------|---------------|----------|
| Dashboard | `/dashboard` | Daily ritual, missions, forecast, Seal the day |
| Quest log | `/tasks` | Categories, XP preview, boss link, complete for rewards |
| Campaigns | `/campaigns` | Campaigns as bosses; progress from linked task damage |
| Achievements | `/achievements` | Merit unlocks from engine rules |
| The Vault | `/vault` | Pending boxes → open → inventory |
| Profile vault | `/profile` | Equip cosmetics; streak calendar; shields / utility cards |
| Login | Keycloak | Seed user for local demo |

Task workflow details: [hierarchy, ordering, deletion, scheduling, and reminders](docs/task-board.md).

### How rewards work (short)

- Completing an XP-enabled task goes through `GamificationEngine` (formula, daily cap, streak bonus, optional variable bonus, weekly-challenge bonus).  
- Linked tasks deal boss damage (`difficulty × bossDamageFactor`).  
- Streaks settle via **lazy close** on `GET /api/gamification/daily` — forgetting “Seal the day” does not break integrity.  
- Loot is **earn-only** (milestones, achievements, weekly reset). Opening rolls rewards into inventory (shields, boosts, titles, frames).

Swagger (dev profile): http://localhost:8082/swagger-ui/index.html

---

## Quick start

**Prerequisites:** Docker Desktop · JDK 21 · Node.js 20+

Secrets live in **gitignored** `docker/.env` (never commit them). Compose and Spring require them.

```powershell
# 0) Local secrets (once per machine / after rotation)
cd docker
Copy-Item .env.example .env
# Edit docker/.env — replace every CHANGE_ME_* value with your own secrets
cd ..

# 1) Infrastructure (Postgres + Keycloak + Adminer + Mailpit)
#    realm-render writes keycloak-export/*-realm-realm.json from the template + .env
cd docker
docker compose up -d --wait
cd ..

# 2) Load the same secrets into this shell for host-run Spring
Get-Content .\docker\.env | ForEach-Object {
  if ($_ -match '^\s*#' -or $_ -notmatch '=') { return }
  $k, $v = $_.Split('=', 2)
  Set-Item -Path "Env:$($k.Trim())" -Value $v.Trim()
}

# 3) API — profile `dev`, http://localhost:8082
.\mvnw.cmd spring-boot:run

# 4) UI — http://localhost:4200
cd frontend
npm install
npm start
```

1. Open http://localhost:4200  
2. Sign in with Keycloak seed user **`SEED_USER_USERNAME` / `SEED_USER_PASSWORD`** from your `docker/.env` (not the old hardcoded `testpass`)  
3. You land on the dashboard after OAuth redirect  

Keycloak imports the realm only when the DB is empty (`IGNORE_EXISTING`). After changing `SEED_USER_*`, OAuth secrets, or DB password in `docker/.env`, wipe and recreate once:

```powershell
cd docker
docker compose down -v
docker compose up -d --wait
```

| Service | Port / URL |
|---------|------------|
| Angular | http://localhost:4200 |
| Spring Boot | http://localhost:8082 |
| Swagger (`dev` only) | http://localhost:8082/swagger-ui/index.html |
| Keycloak | http://localhost:8080 |
| Adminer | http://localhost:8081 |
| Mailpit (SMTP catcher UI) | http://localhost:8025 |
| Mailpit SMTP | `localhost:1025` |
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

### IntelliJ (preferred day-to-day)

Shared Run/Debug configs live in [`.run/`](.run/) (`Full Stack` on host, **Start Full Stack (Docker)**, infra start/stop, Spring `dev`/`prod`, Angular). Deeper DX notes: [IntelliJ run configs](https://app.notion.com/p/383b2614a9c0817a9666dbf3c5d35d19) (Notion).

### Useful commands

```powershell
# Wipe Docker Postgres volume and re-apply Liquibase on next boot
cd docker
docker compose down -v
docker compose up -d --wait

# Same checks as CI
.\mvnw.cmd test
cd frontend
npm ci
npm run build
npm run test:ci
```

Spring profiles: **`dev`** (default — Swagger on, loot dev grants on) · **`prod`** (quieter, no grants, Swagger off).

### Optional: everything in Docker

Day-to-day stays “infra Docker + host JDK/Node” (above). To smoke-test packaged images instead:

```powershell
cd docker
docker compose --profile app up -d --build
```

Then open http://localhost:4200 (nginx SPA + proxied API). Do not run host `ng serve` / Spring and Compose `frontend` / `backend` at the same time (port clash).

### Local secrets (`docker/.env`)

| Variable | Purpose |
|----------|---------|
| `POSTGRES_PASSWORD` / `SUCCESSHUB_DB_PASSWORD` | Postgres (must match each other for Compose) |
| `KEYCLOAK_ADMIN` / `KEYCLOAK_ADMIN_PASSWORD` | Keycloak master console bootstrap |
| `SUCCESSHUB_OAUTH_CLIENT_SECRET` | Confidential OAuth client (`successhub-backend`) |
| `SUCCESSHUB_KEYCLOAK_ADMIN_CLIENT_SECRET` | Service-account client for admin API |
| `SEED_USER_USERNAME` / `SEED_USER_PASSWORD` | Local demo user imported with the realm |

Tracked files only reference `${VAR}` (or a template). Generated realm JSON is gitignored. CI runs Gitleaks on PRs.

### Non-local hosts (env overrides)

No code edits — set `SUCCESSHUB_*` (and usually `SPRING_PROFILES_ACTIVE=prod`). Important ones:

| Variable | Notes |
|----------|-------|
| `SUCCESSHUB_FRONTEND_URL` | Post-login / logout SPA URL (local default `http://localhost:4200/`) |
| `SUCCESSHUB_CORS_ORIGINS` | Allowed CORS origins |
| `SUCCESSHUB_OAUTH_REDIRECT_URI` | Must match Keycloak client |
| `SUCCESSHUB_OAUTH_CLIENT_SECRET` | **Required** — no weak default in `application.yaml` |
| `SUCCESSHUB_KEYCLOAK_ADMIN_CLIENT_SECRET` | **Required** — admin service account |
| `SUCCESSHUB_DB_PASSWORD` | **Required** — JDBC password |
| `SUCCESSHUB_DB_URL` / `SUCCESSHUB_DB_USER` | JDBC URL / user |

Full table + Keycloak checklist: [Auth env (W9)](https://app.notion.com/p/3e5b2614a9c081279dc8f754ef1a355e) · [Docker apps (W10)](https://app.notion.com/p/3e8b2614a9c08105adc0e6d135b0dc3c) (Notion).

---

## What’s intentionally out of scope

- Hosted public demo / CD pipeline (CI is PR-only: [`.github/workflows/ci.yml`](.github/workflows/ci.yml); notes in [GitHub Actions CI](https://app.notion.com/p/383b2614a9c081bfb59ffea5b0e7621a))  
- Boss V2 (crusades, henchmen), email/push notifications, real-money store  
- User timezone (day boundaries use **server TZ** in V1)

Those live on the project’s Post-MVP backlog in Notion — not half-implemented here.

---

## Repo map

| Path | Contents |
|------|----------|
| `src/main/java/...` | Spring Boot API, gamification domain, BFF security |
| `src/main/resources/db/changelog/` | Liquibase migrations |
| `frontend/` | Angular SPA |
| `docker/` | Compose for Postgres / Keycloak / Adminer (+ optional `app` profile) |
| `docs/` | Technical guides and README demo GIFs |
| `.run/` | IntelliJ shared run configurations |
| `.github/workflows/` | PR CI |

---

## License

Private portfolio project — all rights reserved unless otherwise noted.
