# SECURITY

What I did, and what I know is missing.

## Passwords and sessions

Passwords are bcrypt with cost 12. Minimum eight characters, at least one letter and one number,
and a short list of common passwords is rejected. Nothing logs a password, and no endpoint returns
one.

The access token lives for fifteen minutes and is held in memory on the client. The refresh token is
httpOnly, Secure in production, `SameSite=Lax`, and scoped to the auth path. Refresh tokens are
stored as SHA-256 hashes, rotated on every use, and a reused token revokes the whole family. Reset
tokens are random, stored hashed, single use, and expire after thirty minutes. A password change
revokes every session that user had.

## Requests and data

Every request body is validated at the route layer and Mongo queries are built from strings, never
from raw objects. Every resource query is scoped to the caller's user id, and admin routes sit
behind a role check. Plan limits are read from the subscription record on the server, not from the
token and not from the request.

The website URL is checked before it is stored: http and https only, the domain has to resolve, and
localhost and private address ranges are rejected. That matters because the crawler fetches whatever
is stored. The crawler sends a named User-Agent, has a timeout on every request, respects
robots.txt, and follows at most five same origin pages.

Webhooks are verified against the raw body with an HMAC before anything is parsed, and duplicate
event ids are ignored.

Secrets are environment variables only. `.env` is git ignored and `.env.example` has placeholders.
There is a rate limit on sign up, login, refresh, forgot password and reset password, ten to sixty
requests per fifteen minutes per address.

## Known gaps

Email is mocked, so a password reset link is only visible to someone who can read the server log.
That is fine for a demo and wrong for production.

The mock billing provider trusts an HMAC secret that lives in the same environment as the app. It
proves the sync path works, not that a third party signed anything.

The rate limiter counts in process. On serverless that means per instance, so it slows a brute force
attempt rather than stopping it. A shared counter belongs in the database or Redis.

There is no CSRF token on the refresh or logout endpoints. `SameSite=Lax` plus a path scoped cookie
is the mitigation, and an explicit Origin check is the next thing I would add.

There is no per target domain rate limit on the crawler yet, so one account could hammer a single
site with audits.

Logs go to the platform and are short lived, so an incident review is limited.

Test coverage is unit and integration level plus a scripted end to end run. There is no browser
level test of the UI.

## If you find something

The repo is public, so open an issue, or email the address on my CV. I would rather hear it from
you than find out later.
