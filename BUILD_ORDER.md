# Build order

Order chosen so that every step ends with something demoable, and so the risky parts are proved
early rather than at the end. Hours are for a focused developer with AI help.

| # | Step | Done when | Hours |
| --- | --- | --- | --- |
| 0 | Skeleton, env, CI, health route | `npm run lint && npm run test` green in CI (commit the generated `package-lock.json`, then switch CI to `npm ci`) | 0.5 |
| 1 | Mongo models + plan rules | plans tests pass | 0.5 |
| 2 | Auth: signup, login, refresh rotation, logout, forgot/reset, roles | can sign up, refresh twice, log out, and a reused token is rejected | 4 |
| 3 | Billing: provider interface, checkout, webhook verify + sync, plan limits, downgrade | mock payment flips plan; replaying the webhook changes nothing | 4 |
| 4 | URL validation + crawler + checks + scoring | two real sites audited, report saved, a dead domain rejected | 5 |
| 5 | Scheduler + run keys + retries + run history | duplicate tick creates one run; killed run is retried once | 2.5 |
| 6 | AI suggestions from saved report | suggestions stored for Pro, hidden for Free | 1.5 |
| 7 | Dashboard screens and states | full click-through works on mobile width | 5 |
| 8 | Deploy + env wiring + test account + seed | live URL works from a clean browser | 2.5 |
| 9 | Docs + screen recording | README/DECISIONS/SECURITY final, 2-4 min video | 3 |

Total: about 28 hours of focused work, plus the recording and the reading time.

## Two-day schedule (if she goes ahead)

**Day 1 (Wed Dec 23)** - steps 0-4 by evening: skeleton, auth, billing, crawler working locally.
Checkpoint: one real site audited end to end from a curl call.

**Day 2 (Thu Dec 24)** - steps 5-7 by afternoon, deploy and seed in the evening.
Checkpoint: live URL, signed-in click-through works, one scheduled run completes.

**Morning (Fri Dec 25, before 11:42 AM)** - recording, README/DECISIONS/SECURITY final read,
email to HR with live URL, test credentials, repo link, video link. Submit by 10:30 AM, not 11:40.

## Demo script for the recording (2-4 minutes)

1. Sign up, land on dashboard, show empty state.
2. Billing: pick Pro, pay in test mode, show the plan change and the limit going up.
3. Add a real site; show a fake domain being rejected first.
4. Trigger an audit; show the run in "running" then "success" with a score.
5. Open the report: category scores, three or four failing checks with details.
6. Show AI suggestions and how they map to failed checks.
7. Show run history and the admin panel (users, disable).
