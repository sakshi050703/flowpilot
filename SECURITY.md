# SECURITY

Measures taken and known gaps. Keep this honest: a short accurate list beats a long aspirational one.

## Measures

- **Passwords**: bcrypt (cost 12), never logged, never returned by any endpoint. Minimum length
  and a common-password check on signup.
- **Tokens**: short-lived access token (15 min) in memory on the client; refresh token in an
  httpOnly, Secure, SameSite=Lax cookie scoped to the API path. Refresh tokens stored hashed,
  rotated on every use, family revoked on reuse detection or logout.
- **Reset tokens**: random 32 bytes, stored hashed, single use, 30-minute expiry, invalidated on
  password change.
- **Transport**: HTTPS only in production; helmet security headers; HSTS via the host.
- **CORS**: explicit allowlist of the web origin, credentials enabled, no wildcard.
- **Input validation**: every request body validated at the route layer; unknown fields stripped;
  Mongo query objects never built from raw user input.
- **SSRF**: the website URL is validated (http/https only, DNS must resolve, private and loopback
  addresses rejected) and the crawler follows at most 5 same-origin internal pages. [TODO: also
  re-resolve DNS before each fetch and block redirects to private ranges - DNS rebinding.]
- **Crawler**: identified User-Agent, timeouts on every request, response size cap, respects
  robots.txt, never executes JavaScript.
- **Authorization**: every resource query is scoped by `userId`; admin routes behind
  `requireAdmin`; plan limits enforced server-side from `Subscription`, not from the JWT.
- **Webhooks**: signature verified against the raw body before parsing; duplicate event ids
  ignored; no user-controlled data used to look up the secret.
- **Rate limiting**: in-process limiter on signup, login, refresh, forgot-password and reset
  (10-60 requests per 15 minutes per IP). Single-instance only; see known gaps.
- **Secrets**: environment variables only, `.env` git-ignored, `.env.example` holds placeholders.
- **Logging**: no tokens, passwords or full cookies in logs; request ids for correlation.
- **Admin disable**: revokes all refresh token families for that user immediately.

## Known gaps

- Email is mocked (console log), so password reset links are visible only to whoever can read
  server logs. Real deployments must send them by email.
- The mock billing provider signs its checkout session and webhook payload with an HMAC secret
  that lives in the environment. That is a real signature check, but the "gateway" is ours, so
  it proves the sync path, not a third-party integration.
- No per-user crawl rate limit yet, so a single account could hammer one target site.
- No CSRF token on the refresh endpoint; mitigated by SameSite=Lax and a path-scoped cookie.
  [TODO: add an explicit Origin check on refresh and logout]
- Free-tier hosting logs are short-lived and not centralised, so an incident review is limited.
- No dependency scanning beyond `npm audit` in CI. [TODO: add]
- Test coverage is unit and integration level (56 tests) plus a manual end-to-end script that
  audits one live site; there is no browser-level test of the UI.
