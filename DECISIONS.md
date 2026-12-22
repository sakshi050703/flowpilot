# DECISIONS

What was built vs skipped, the three hardest trade-offs, how idempotency / token rotation /
webhook sync work, every change from the preferred stack, every mock, and the 10k-user plan.

Status tags: **[BUILT]** done and verified, **[DRAFT]** decided but not finished yet,
**[TODO]** still open. Nothing is marked [BUILT] until it actually runs.

## 1. What was built vs skipped

| Requirement | Status | Notes |
| --- | --- | --- |
| Email + password signup/login, hashed passwords | [DRAFT] | bcrypt, cost 12 |
| Access + refresh tokens, rotation, revocable logout | [DRAFT] | see section 4 |
| Forgot password, single-use time-limited token | [DRAFT] | email mocked |
| Roles: user, admin; admin can list and disable | [DRAFT] | |
| Plan checkout in test mode | [DRAFT] | provider: see section 6 |
| Webhook/callback sync, signature verified | [DRAFT] | see section 5 |
| Server-side plan limits | [BUILT] | `apps/api/src/domain/plans.js`, unit-tested |
| Downgrade behaviour | [DRAFT] | keep oldest site active, pause the rest |
| URL validation (format, DNS, live request) | [DRAFT] | format + private-address checks built and tested |
| Crawl: homepage + up to 5 pages, timeouts, UA, robots.txt | [TODO] | |
| 13 checks across performance/SEO/accessibility/content | [TODO] | definitions listed in `auditService.js` |
| Structured JSON report with category + overall score | [TODO] | |
| Failed runs recorded with a reason, job never crashes | [TODO] | |
| Background scheduling per plan, idempotent, retry with backoff | [TODO] | |
| AI suggestions from the saved report only | [TODO] | |
| Dashboard screens with loading/empty/error states | [TODO] | |
| Deployment, CI, README, SECURITY.md, screen recording | [TODO] | |

Skipped or scaled down (state why in this table as the build progresses): PageSpeed Insights
optional check, priority queue beyond a simple ordering rule, per-page issue grouping.

## 2. The three hardest trade-offs

1. **Mock billing vs real gateway in test mode.** A real test-mode gateway scores higher but
   costs account setup time and can fail on verification, which would leave the whole billing
   flow undemoable. Chosen: one `BillingProvider` interface with a mock implementation that
   emits the same events (payment success, plan change, cancel, payment failed) through the same
   webhook handler. Cost: fewer points on the billing criterion. Benefit: the sync logic, the
   signature check and the state machine are real and testable without an account.
2. **node-cron inside the API process vs a separate worker.** No Redis, no second service, but
   the schedule dies when the process sleeps or restarts. Chosen: cron tick plus a database
   "due now" query and a run lock, so a missed tick is caught by the next one and a duplicate
   tick is harmless. Cost: up to one tick of delay. Benefit: one process, one deploy.
3. **Fetch + Cheerio vs headless browser.** Cheerio cannot see client-rendered content, so
   React-only sites look thin. Chosen: fetch + Cheerio, because a headless browser cannot run on
   the free tiers used here. Cost: some SPA sites score badly on content checks. Benefit: fast,
   cheap, and honest about what was measured (recorded per check in the report).

## 3. Scoring logic

Each check has a weight. Category score = (sum of weights passed / sum of weights) * 100,
rounded. Overall score = weighted average of category scores, performance 30%, SEO 30%,
accessibility 20%, content 20%. A check that could not be measured (timeout, blocked) is
recorded as `passed: false` with a `detail` explaining why, and is excluded from its category
denominator only if the page itself failed to load. [DRAFT - confirm against the final code]

## 4. Idempotency and token rotation

**Refresh token rotation.** Each login issues a refresh token stored as a hash with a `familyId`.
Refreshing marks the old row `rotatedAt` and issues a new row in the same family. Presenting an
already-rotated token revokes the whole family (reuse detection) and forces a fresh login.
Logout revokes the family. Disabling a user revokes all their families.

**Idempotency of audits.** Every run has `runKey = websiteId + ':' + slotStartISO`, with a unique
index. A cron tick, a retry or a double click that produces the same key hits the duplicate-key
error, which is treated as "already queued" rather than an error. Retries reuse the same key and
increment `attempt`, so a crash mid-run cannot produce two reports. A `running` run older than
the crawl timeout is marked failed by the next tick, which is what makes crash recovery work
without a queue service.

## 5. Webhook sync

`POST /api/billing/webhook` reads the raw body (kept by the JSON parser's `verify` hook), checks
the provider signature, normalises the event to `{ id, type, plan, userId, periodEnd }`, and
applies it in one transaction-like step: append the event id to `Subscription.events` only if it
is not already there, then update plan/status. Duplicate event ids are acknowledged with 200 and
ignored. Events out of order are resolved by comparing `periodEnd` and event timestamp, never by
arrival order. The user's `plan` field on `User` is a projection of `Subscription`; the server
always reads the plan from `Subscription` when enforcing limits.

## 6. Changes from the preferred stack, and mocks

| Item | Preferred | Used | Why | Trade-off |
| --- | --- | --- | --- | --- |
| Language | not specified | JavaScript, not TypeScript | two-day budget, faster to finish and explain | fewer compile-time guarantees; JSDoc on service interfaces |
| Billing | any gateway test mode | mock provider behind `BillingProvider` | no account/verification dependency | fewer points than a real test-mode gateway |
| Email | mock or Mailtrap | console log via `logger` | no account needed | reset links only visible in server logs |
| AI | OpenRouter/Gemini/Groq/Ollama | [TODO: chosen provider] | free tier | rate limits; retried with backoff |
| Redis/queue | optional | none, Mongo-based lock | one less service | no true priority queue; ordering rule instead |

## 7. Scaling to 10k users and the first bottleneck

10k users on a 15-minute Business schedule is roughly 11 audits/minute at steady state; at ~6
page fetches each that is about 70 outbound requests/minute, which is fine for a worker but not
for a request-handling process. First bottleneck: the single API process doing cron, crawl and
HTTP at once, so crawl latency would start delaying user requests. Fix order: (1) move the
scheduler and crawler into a separate worker process reading the same Mongo collection with
`findOneAndUpdate` leases, (2) add a real queue with per-plan priority once more than one worker
exists, (3) cache robots.txt and sitemap per domain, (4) index `AuditRun` by `websiteId + createdAt`
and cap stored report size, (5) add per-domain rate limiting so a customer cannot get their own
site blocked. Mongo itself is fine at this size; the audit collection is the first thing to
partition or archive.
