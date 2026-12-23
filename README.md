# FlowPilot

I built this for the EdgeLink Technology full stack (MERN) assignment. It is a small website
audit service. You sign up, pick a plan, add a site you own, and a background job crawls it on a
schedule and scores it. Paid plans also get a short list of things to fix, written from the saved
report.

Live app: https://flowpilot-web-theta.vercel.app
Repo: https://github.com/sakshi050703/flowpilot

Test account: demo@flowpilot.dev / FlowPilotDemo123. It is already on the Pro plan with one site
audited, so you can look around without paying. The same account can see the admin panel. There is
a second account, admin@flowpilot.dev / FlowPilotAdmin123, if you want to check the disable and
enable buttons against a user that is not you.

Payments are a mock gateway. The pay button does not take a card and nothing is charged.

## What it does

Sign up with email and password. Passwords are hashed with bcrypt, and the login hands out a short
lived access token plus a refresh token in an httpOnly cookie. Refreshing rotates the token and
the old one is rejected if it turns up again. Logout revokes the whole family of tokens, and so
does disabling an account from the admin panel.

There are three plans. Free gets one site audited daily. Pro gets ten sites hourly. Business gets
unlimited sites every fifteen minutes and goes first in the queue. The server enforces all of
that, so a Free user cannot set an hourly schedule by editing the request. If a paid account drops
to Free with more sites than the plan allows, the oldest site stays active and the rest are
paused. Nothing is deleted, so upgrading again brings them back.

When you add a site the URL is checked before it is saved. The domain has to resolve and the site
has to answer, otherwise you get an error instead of a dead website in your list. An audit fetches
the homepage and up to five internal pages, respecting robots.txt, and runs thirteen checks:
HTTPS, status code, response time, page size, title, meta description, internal links, robots.txt,
sitemap.xml, structured data, H1 count, heading order and image alt text. Each check has a weight.
Category scores are passed weight over total weight, and the overall score is 30 percent
performance, 30 percent SEO, 20 percent content and 20 percent accessibility.

Every run is stored with its report, so the history is real and not recomputed on the page. A run
that cannot reach the site is marked failed with the reason, and it is retried with a backoff up to
three attempts. Runs are keyed by site and minute, so a duplicate tick or a double click cannot
create two reports for the same slot.

## Stack and why

Next.js App Router with Tailwind for the front end. Express for the API, split into routes,
services and data. MongoDB Atlas M0 for the database. Fetch and Cheerio for the crawl.

The API is one Express app, deployed to Vercel as a single serverless function. The front end
proxies `/api/*` to it, so the browser only ever talks to one origin and the refresh cookie stays
first party. I picked that over two hosts with different domains because the cookie setup is the
part that quietly breaks.

Scheduled audits need a process that is always awake. A serverless function is not that, so the
scheduler is an HTTP endpoint (`/api/cron/tick`, protected by a secret) that an external cron calls
every five minutes. The endpoint does the same work the in process cron does locally: find what is
due, queue it, process the queue in plan order. You can also press Run audit now on a site page.

## Run it locally

You need Node 20 or newer and a MongoDB connection string (Atlas M0 or a local mongod).

```bash
git clone https://github.com/sakshi050703/flowpilot.git && cd flowpilot
cp .env.example .env
npm install
```

Fill in `.env`: `MONGODB_URI` (or `MONGODB_USER`, `MONGODB_PASSWORD`, `MONGODB_HOST`),
`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`. Everything else has a working default. Billing and AI
both default to mock, so you need no accounts at all to run this.

```bash
npm run dev:api    # http://localhost:4000
npm run dev:web    # http://localhost:3000
```

Checks:

```bash
npm run lint
npm run test                              # 57 API tests, 3 web tests
npm run e2e --workspace apps/api          # full flow against an in memory MongoDB and a live site
```

The e2e script starts its own MongoDB, signs a user up, rotates and reuses a refresh token, pays in
mock mode, adds a real website, audits it and checks the report and the suggestions. It needs
internet access for the crawl.

## What is mocked

Email is a console log, so password reset links appear in the server log and nowhere else. The
payment gateway is a mock behind a `BillingProvider` interface: it signs a checkout session, the
pay button posts it back, and the result goes through the same webhook handler a real gateway
would use, including the signature check and the duplicate event check. The AI step is a
deterministic mock in this deployment, described in `DECISIONS.md`.

Nothing here needs a paid account, a card or a paid host.
