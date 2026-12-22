# FlowPilot

Website audit SaaS built for the EdgeLink Technology Full Stack (MERN) technical assessment.

Users sign up, pick a plan, add a real website, and a background job audits it on a schedule.
The audit is scored and saved, and for paid plans a free AI model turns the report into
"what to fix first" suggestions.

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | Next.js (App Router) + Tailwind, JavaScript |
| Backend | Node.js + Express, layered routes -> services -> data |
| Database | MongoDB + Mongoose (Atlas M0 free tier, or local mongod) |
| Jobs | node-cron tick + run locks in Mongo (no Redis, no extra service) |
| Crawler | fetch + Cheerio |
| AI | OpenRouter / Gemini / Groq free tier, or a mock provider |
| Billing | test-mode gateway or the built-in mock provider |
| Hosting | Vercel (web) + Render/Railway (API) |

## Local setup (under 10 minutes)

Requirements: Node 20+, and a MongoDB connection string (Atlas M0 or local).

```bash
git clone <repo-url> flowpilot && cd flowpilot
cp .env.example .env          # then fill the values below
npm install                   # installs both apps (npm workspaces)
```

`.env` values you must set:

- `MONGODB_URI` - Atlas M0 string or `mongodb://127.0.0.1:27017/flowpilot`
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` - any two long random strings
- `AI_PROVIDER` - `mock` works offline; `openrouter` needs `AI_API_KEY` and `AI_MODEL`
- `BILLING_PROVIDER` - `mock` works with no account

Run the API and the web app in two terminals:

```bash
npm run dev:api    # http://localhost:4000  (health: /health)
npm run dev:web    # http://localhost:3000
```

The web app proxies `/api/*` to the API, so the browser only ever talks to port 3000
and the refresh-token cookie stays first-party.

Run checks the same way CI does:

```bash
npm run lint
npm run test      # 56 unit and integration tests, no database needed
npm run e2e --workspace apps/api   # optional: full flow against an in-memory MongoDB + a real site
```

`npm run e2e` starts an in-memory MongoDB, signs up a user, rotates and reuses refresh tokens,
pays in mock mode, adds a real website, runs a real audit and checks the report and AI
suggestions. It needs internet access for the crawl and downloads a mongod binary on first run.

Seed the demo data (one paid user, two real websites, one completed audit):

```bash
npm run seed --workspace apps/api   # TODO(step 9), not written yet
```

## Demo account

| Field | Value |
| --- | --- |
| URL | TODO after deploy |
| Email | TODO |
| Password | TODO |
| Payment | mock provider: press "Pay" on the checkout screen (no card) |

## What works today

- Auth: signup, login, refresh rotation with reuse detection, revocable logout, forgot/reset
  password (email mocked), roles, admin disable.
- Billing: plans, HMAC-signed mock checkout, webhook with signature verification, replay-safe
  event log, server-side plan limits, downgrade that pauses instead of deletes.
- Audits: URL validation (format, DNS, live request), crawl of homepage + up to 5 pages with
  robots.txt respected, 13 checks, weighted category and overall scores, stored JSON report.
- Jobs: one-minute cron tick, per-plan intervals, run keys (one run per website per slot),
  retry with backoff, stale-run recovery, run history rows.
- AI: suggestions generated from the stored report only, Pro/Business only, mock provider when
  no key is set.
- Not built yet: the dashboard screens, deployment, the screen recording.

## Screens

- `/signup`, `/login`, `/forgot-password`
- `/dashboard` - plan, websites, last score, last run
- `/websites` - add/edit/pause
- `/websites/[id]` - overall score, category scores, issues, run history, AI suggestions
- `/billing` - plan table and checkout
- `/admin` - users, disable/enable, recent runs

## What is mocked, and why

Every mock is behind a clean interface and recorded in `DECISIONS.md`:
email (console log), and the billing provider when `BILLING_PROVIDER=mock`.
Nothing here needs a paid key, a card or a paid host.

## Repo layout

```
apps/api    Express API: routes -> services -> data
apps/web    Next.js app router frontend
docs/       screenshots, sample audit report JSON
```

Design notes: `DECISIONS.md`. Security notes: `SECURITY.md`. Build order: `BUILD_ORDER.md`.
