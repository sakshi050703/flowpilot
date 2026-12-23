# DECISIONS

What I built, what I skipped, the three decisions that were actually hard, and how the fiddly parts
work. I wrote this while building, so it reflects the code that is deployed.

## What is built

Auth with hashed passwords, access and refresh tokens, rotation, revocation on logout, a single use
password reset, and user and admin roles. Admin can list users and disable an account, which also
kills every session that account had.

Billing with three plans, a checkout, a webhook with signature checking and duplicate protection,
server side plan limits and a downgrade that pauses sites instead of deleting them.

Audits: URL validation, a crawl of the homepage plus up to five internal pages with robots.txt
respected, thirteen weighted checks, category and overall scores, a stored JSON report and a
failure path that records the reason instead of crashing.

Jobs: per plan intervals, run keys that stop duplicates, retry with backoff, recovery for runs that
were interrupted, and run history on the site page.

AI suggestions, generated from the stored report only, for Pro and Business.

Dashboard screens for sign up, login, reset, plan and billing, site list, site detail with score,
checks, history and suggestions, and the admin panel. Loading, empty and error states are on every
screen, and the layout holds at mobile width.

Skipped: PageSpeed Insights (optional in the brief), a real priority queue (Business goes first
inside each tick, which is an ordering rule, not a queue), and per page issue grouping.

## The three decisions I would defend

**Mock gateway instead of a real one in test mode.** A real test mode gateway scores better on the
brief. It also needs an account, and in India a Razorpay or Stripe account can want business details
before it gives you test keys. I did not want the whole billing story to depend on that. So there is
one `BillingProvider` interface, a mock implementation, and the same webhook handler for both. The
mock signs its checkout session with an HMAC, the pay button posts it back, and the result goes
through signature verification, event de duplication and the plan projection exactly like a gateway
callback would. Swapping in Razorpay means writing one adapter. The cost is fewer points on the
billing criterion and I knew that when I chose it.

**One Express app as a serverless function, with the front end proxying to it.** The brief allows
the backend on Vercel. I could have run the API on Render and the front end on Vercel, but then the
browser is on one domain and the API on another, and the refresh cookie becomes a cross site cookie
with `SameSite=None`, which is exactly the thing that breaks in a demo. Instead Next.js rewrites
`/api/*` to the function, the browser sees one origin, and the cookie stays first party. The cost is
that the rewrite is a server side proxy, so I cannot rely on the client seeing the API host.

**A five minute HTTP tick instead of a long running scheduler.** `node-cron` is in the repo and runs
when you start the API locally. On Vercel there is no always on process, and Hobby cron only runs
once a day, which would make the Business plan a lie. So the scheduler is an endpoint that an
external cron calls every five minutes. It does the same work: find due sites, queue them by run
key, process in plan order. The cost is a dependency on a third party pinger, and up to five minutes
of drift on a fifteen minute schedule. That trade is written down here rather than hidden.

## Scoring

Every check has a weight from one to three. A category score is the passed weight divided by the
total weight in that category, as a percentage. The overall score weights performance and SEO at 30
percent each, and content and accessibility at 20 percent each. A check that could not be measured
is recorded as failed with the reason in its detail line, which is why a site that blocks the
crawler still produces a report instead of an error. If the homepage itself does not answer, the run
fails and there is no score.

## Tokens and idempotency

Each login stores a refresh token as a SHA-256 hash with a family id. Refreshing marks the old row
as rotated and issues a new one in the same family. If an already rotated token is presented again,
I treat it as a stolen token, revoke the family and force a login. Logout revokes the family. A
password reset revokes every family for that user. Disabling an account does the same.

A run is keyed by website id and the minute it was scheduled for, with a unique index on that key.
A cron tick that fires twice, a retry, or someone double clicking Run audit now all resolve to the
same row, so a crash in the middle cannot leave two reports for one slot. Retries reuse the row and
increment the attempt count. A run that was left in `running` longer than the crawl timeout is put
back in the queue by the next tick. After three attempts it is marked failed with the last reason.

## Webhook sync

`POST /api/billing/webhook` reads the raw body, checks an HMAC-SHA256 signature with a timing safe
compare, and normalises the event to a small shape. Applying an event first looks for its id in the
subscription's event log. If it is there, the endpoint answers 200 and changes nothing. Otherwise it
appends the event, updates the plan and status, projects the plan onto the user, and pauses sites
beyond the new limit when the plan shrinks. A late event whose period end is older than the stored
one is recorded but does not move the plan, so ordering is decided by period end and never by
arrival order.

## Changes from the preferred stack, and mocks

JavaScript rather than TypeScript, because I had two days and wanted to spend them on the crawl and
the billing state machine. Fewer compile time guarantees, and I used JSDoc on the service
interfaces to compensate.

Billing is a mock, explained above. Email is a console log, so the reset link is in the server log.
The AI step is a deterministic mock in this deployment: it reads the failing checks and writes a
sentence per failure. The OpenRouter and Gemini adapters are both implemented and unit tested, and
switching is one environment variable plus a key. I did not add a model account because I could not
create a free key without another account on her email, and I did not want to leave the demo
depending on a key that might hit a rate limit during review. The stored suggestion record says
`provider: mock`, so nothing pretends otherwise.

No Redis and no queue service. The run key and the claim step do the locking.

## If this had to hold ten thousand users

Ten thousand accounts on a fifteen minute schedule is about eleven audits a minute, and at six page
fetches each that is roughly seventy outbound requests a minute. The crawl is the first thing that
breaks, not the database. The single function does scheduling, crawling and user requests, so crawl
time starts showing up as latency on the dashboard. I would split the scheduler and the crawler into
their own worker that leases rows with `findOneAndUpdate`, then add a real queue with per plan
priority once there is more than one worker. After that: cache robots.txt and sitemap per domain,
cap stored report size, index `AuditRun` by site and date, and rate limit per target domain so one
customer cannot get their own site blocked by their own audit schedule. Mongo is fine at this size.
The audit collection is the first thing I would archive.
