# DECISIONS

What was built vs skipped, the three hardest trade-offs, how idempotency / token rotation /
webhook sync work, every change from the preferred stack, every mock, and the 10k-user plan.

Status tags: **[BUILT]** works and is covered by tests, **[PARTIAL]** some of it works,
**[TODO]** not started. Nothing is marked [BUILT] unless a test exercises it.

Verified at the time of writing: `npm run test` runs 56 tests (auth, billing, crawler, checks,
queue, AI, plans, URL validation) and `npm run e2e` runs a 20-check end-to-end script against an
in-memory MongoDB and one real public site, all passing.

## 1. What was built vs skipped

| Requirement | Status | Where |
| --- | --- | --- |
| Email + password signup/login, bcrypt cost 12 | [BUILT] | `services/authService.js`, `tests/auth.test.js` |
| Access + refresh tokens, rotation, revocable logout | [BUILT] | same; reuse of an old token revokes the family |
| Forgot password, single-use time-limited token | [BUILT] | email mocked to the server log |
| Roles user/admin, admin can list and disable accounts | [BUILT] | `routes/admin.js`; disabling revokes all sessions |
| Plan checkout in test mode | [BUILT] | mock provider, HMAC-signed checkout session |
| Webhook sync with signature verification | [BUILT] | `handleWebhook`, raw body + HMAC, replay-safe |
| Server-side plan limits | [BUILT] | `assertCanAddWebsite`, schedule clamping |
| Downgrade behaviour | [BUILT] | keep oldest site active, pause the rest, never delete |
| URL validation: format, DNS, live request | [BUILT] | `services/urlCheck.js` |
| Crawl homepage + up to 5 pages, timeouts, UA, robots.txt | [BUILT] | `services/crawler.js` |
| 13 checks across performance/SEO/content/accessibility | [BUILT] | `services/auditChecks.js` |
| Structured JSON report, category + overall score | [BUILT] | `buildReport` |
| Failed runs recorded with a reason, job never crashes | [BUILT] | retry with backoff, then `failed` |
| Background scheduling per plan, idempotent, retry-safe | [BUILT] | `services/auditQueue.js`, `schedulerService.js` |
| AI suggestions from the saved report only | [BUILT] | `services/aiService.js` (mock + OpenRouter adapter) |
| Dashboard screens with loading/empty/error states | [TODO] | `apps/web` screens are stubs |
| Deployment, screen recording | [TODO] | CI workflow and docs exist; nothing deployed |

Scaled down on purpose: PageSpeed Insights (optional in the PDF) is not implemented; "queue
priority" is an ordering rule inside one tick rather than a real priority queue; per-page issue
grouping is not done (the report scores the homepage and lists pages crawled).

## 2. The three hardest trade-offs

1. **Mock billing vs a real gateway in test mode.** A real test-mode gateway scores higher but
   costs account setup time (and in India a Razorpay/Stripe test account can need business
   details) and can fail on verification, leaving the whole billing flow undemoable. Chosen: one
   `BillingProvider` interface with a mock implementation that raises the *same* events a gateway
   would (payment success, plan change, cancel, payment failed) through the *same* verified
   webhook handler. Cost: fewer points on the billing criterion. Benefit: the sync logic,
   signature check and state machine are real and tested without an account.
2. **node-cron inside the API process vs a separate worker.** No Redis, no second service, but
   the schedule dies when the process sleeps or restarts. Chosen: a one-minute cron tick plus a
   database "due now" query and a run lock, so a missed tick is caught by the next one and a
   duplicate tick is harmless. Cost: up to one tick of delay and a free host that sleeps still
   stops the clock (documented as a deploy risk). Benefit: one process, one deploy.
3. **fetch + Cheerio vs a headless browser.** Cheerio cannot see client-rendered content, so
   React-only sites look thin. Chosen: fetch + Cheerio because a headless browser cannot run on
   the free tiers used here. Cost: some SPA sites score badly on content checks. Benefit: fast,
   cheap, and honest about what was measured (every check carries a `detail` string).

## 3. Scoring logic

Each check has a weight (1-3). Category score = passed weight / total weight in that category,
as a percentage. Overall score = 30% performance + 30% SEO + 20% content + 20% accessibility.
A check that cannot be measured (timeout, blocked) is recorded as failed with the reason in
`detail`. A site that does not answer at all does not get a score: the run is marked failed with
the reason, which is the PDF's requirement.

## 4. Idempotency and token rotation

**Refresh token rotation.** Each login issues a refresh token stored as a SHA-256 hash with a
`familyId`. Refreshing marks the old row `rotatedAt` and issues a new row in the same family.
Presenting an already-rotated token is treated as reuse: the whole family is revoked and the
caller must log in again. Logout revokes the family. Disabling a user revokes every family.
A password reset also revokes every family.

**Idempotency of audits.** Every run has `runKey = websiteId + ':' + slotStartISO` (minute
precision) with a unique index. A cron tick, a retry or a double click that produces the same key
hits the duplicate-key error, which the queue treats as "already queued" rather than an error.
Retries reuse the same run row and increment `attempt`, so a crash mid-run cannot produce two
reports. A run left `running` longer than the crawl timeout is re-queued by the next tick
(`recoverStaleRuns`). After three failed attempts the run is marked `failed` with the last reason.

## 5. Webhook sync

`POST /api/billing/webhook` uses the raw body kept by the JSON parser's `verify` hook, checks an
HMAC-SHA256 signature in `x-flowpilot-signature` with `timingSafeEqual`, then normalises the event
to `{ id, type, userId, plan, periodEnd }`. Applying an event: if the event id is already in
`Subscription.events`, return `{duplicate: true}` and change nothing. Otherwise append the event
id, update plan/status, project the plan onto the user, and pause websites beyond the new limit
when the plan shrinks. A late event whose `periodEnd` is older than the stored one is recorded but
does not change the plan, so events are resolved by period end, never by arrival order.

## 6. Changes from the preferred stack, and mocks

| Item | Preferred | Used | Why | Trade-off |
| --- | --- | --- | --- | --- |
| Language | not specified | JavaScript, not TypeScript | two-day budget, faster to finish and explain | fewer compile-time guarantees |
| Billing | any gateway test mode | mock provider behind `BillingProvider` | no account or verification dependency | fewer points than a real test-mode gateway |
| Email | mock or Mailtrap | console log via `logger` | no account needed | reset links only visible in server logs |
| AI | OpenRouter/Gemini/Groq/Ollama | OpenRouter adapter + a deterministic mock when no key is set | demo works with no key; real adapter is one function | mock suggestions are derived from failed checks, not written prose |
| Queue | optional Redis | none, Mongo-based run key + lock | one less service | no true priority queue; ordering rule instead |
| Tests | lint + tests in CI | node:test + supertest-free HTTP tests, plus an e2e script | no extra test framework | e2e is manual (`npm run e2e`), not in CI |

## 7. Scaling to 10k users and the first bottleneck

10k users on a 15-minute Business schedule is roughly 11 audits/minute at steady state; at ~6 page
fetches each that is about 70 outbound requests/minute. First bottleneck: the single API process
doing cron, crawl and HTTP at once, so crawl latency would start delaying user requests. Fix
order: (1) move the scheduler and crawler into a separate worker reading the same Mongo collection
with `findOneAndUpdate` leases, (2) add a real queue with per-plan priority once more than one
worker exists, (3) cache robots.txt and sitemap per domain, (4) index `AuditRun` by
`websiteId + createdAt` and cap stored report size, (5) add per-domain rate limiting so a customer
cannot get their own site blocked. Mongo itself is fine at this size; the audit collection is the
first thing to archive.
