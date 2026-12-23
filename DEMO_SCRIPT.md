# Screen recording script

Aim for three minutes. Record the browser and your voice. Do not read this word for word, keep it
on a second screen and say it in your own way.

**Before you record**

- Open https://flowpilot-web-theta.vercel.app in a fresh window and sign out if you are signed in.
- Close other tabs so the recording is only the app.
- Have the demo login ready: demo@flowpilot.dev / FlowPilotDemo123.

**1. What it is (about 20 seconds)**

"This is FlowPilot. It is a small website audit service. You sign up, pick a plan, add a website,
and a background job audits it on a schedule and gives it a score. Paid plans also get a list of
things to fix."

**2. Sign up and log in (about 20 seconds)**

Show the sign up form. Type an email and a password. Say: "Passwords are hashed, and login gives a
short access token plus a refresh token in an httpOnly cookie. The refresh token rotates on every
use, and if an old one comes back the session is revoked."

**3. Plans and test payment (about 30 seconds)**

Go to Billing. "Three plans. Free is one website, daily. Pro is ten, hourly, with AI suggestions.
Business is unlimited, every fifteen minutes, and it goes first in the queue." Press Pay in test
mode on Pro. "The gateway is a mock. The pay button posts a signed session back, and that goes
through the same webhook handler a real gateway would use, with the signature check and a duplicate
event check."

**4. Add a real website (about 30 seconds)**

Go to Websites. Type a bad URL first, for example https://thisdoesnotexist12345.com, and show the
error. "The URL is checked before it is saved. The domain has to resolve and the site has to
answer." Then add a real site, for example https://example.com. Show it appear in the list.

**5. Run an audit (about 45 seconds)**

Open the site and press Run audit now. "The crawl fetches the homepage and up to five internal
pages and respects robots.txt. Then thirteen checks: HTTPS, status, speed, page size, title, meta
description, internal links, robots, sitemap, structured data, H1s, heading order and image alt
text. Each check has a weight, and the score is the passed weight over the total."

Point at the score and the category bars. Open one failing check and read its detail line.

**6. What to fix (about 30 seconds)**

Scroll to What to fix first. "This comes from the saved report, not the raw HTML. Pro and Business
only. Free keeps the score." Read one suggestion out loud, then say: "This one is the deterministic
mock provider in this deployment. The Gemini and OpenRouter adapters are in the repo and tested,
switching is one environment variable."

**7. History and admin (about 30 seconds)**

Point at run history. "Every run is stored, with its report. Runs are keyed by site and minute, so
a duplicate tick cannot create two reports." Open Admin. "Admin can list users and disable an
account, and disabling also revokes every session that account had."

**8. Close (about 10 seconds)**

"That is it. The README has the local setup, DECISIONS.md has the trade-offs, and SECURITY.md has
what is still missing."

**If something fails while recording**

Do not restart the whole thing. Say what you expected, refresh once, and carry on. A recording
where you handle a hiccup calmly reads better than a perfect one that sounds scripted.
