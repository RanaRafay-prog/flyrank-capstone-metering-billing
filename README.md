# Usage Metering & Billing Engine

A backend service that meters usage, enforces plan quotas, calculates
AI-token-aware costs, and syncs subscription state with Stripe via
signature-verified, idempotent webhooks.

## What it does

- **Metering** — records billable actions (API calls, AI tokens) with
  exactly-once guarantees via an `Idempotency-Key` header.
- **Quota enforcement** — checks usage against plan limits before allowing
  an action; returns `402` (Free plan, must upgrade) or `429` (Pro plan,
  rate exceeded) with a clear message when over quota.
- **Cost calculation** — converts usage into cost, handling AI token pricing
  rules (cached input is cheaper, reasoning tokens bill as output, token
  categories are priced independently, never summed at the same rate).
- **Stripe subscription sync** — Checkout session creation and webhook
  handling for `checkout.session.completed`, `customer.subscription.updated`,
  and `customer.subscription.deleted`.

## Architecture

```
Client → POST /generate (Idempotency-Key header)
       → tenant lookup (404 if missing)
       → idempotency lookup → found? return original event, unchanged
       → Quota check (services/quota.js) → 402/429 if over limit
       → Meter service (services/meter.js) → INSERT usage_event
       → response includes the recorded event

GET /usage?tenantId=X
       → rollup this month's usage_events → { used, limit, cost_cents }

POST /checkout → mocked Checkout session (see "Important note on Stripe")

Stripe → POST /webhooks/stripe
       → verify signature (invalid → 400)
       → dedup via processed_webhook_events (replay → no-op)
       → update tenant plan / subscription_status

Background: jobs/usageAlertJob.js runs every 60s, logs an alert at 80%/100%
of quota per tenant — off the request path, one tenant's failure doesn't
block the rest of the batch.
```

## Stack

Node.js + Express, SQLite (via Node's built-in `node:sqlite` module — no
native compilation, no Docker required), Stripe SDK (used for real signature
verification; see note below).

## Important note on Stripe

**Stripe does not support account creation from Pakistan.** As a result:

- `POST /checkout` returns a mocked session object in the exact shape
  Stripe's real API would return — no live API call is made.
- Webhook events are generated locally using Stripe's own
  `stripe.webhooks.generateTestHeaderString()` utility, which produces a
  real, validly-signed webhook exactly as Stripe's servers would.
- **Signature verification and event deduplication logic are fully real** —
  the `stripe.webhooks.constructEvent()` call in `routes/webhooks.js` is the
  same code that would run against a live Stripe account. Only the event
  *source* is simulated.

See `test-webhook.js` and `test-forged-webhook.js` for the scripts used to
generate and send test events, and `EVIDENCE.md` for real, captured proof
this works end-to-end.

## Plans

| Plan | API calls/month | AI tokens/month | Price      |
|------|------------------|------------------|------------|
| Free | 1,000            | 100,000          | $0         |
| Pro  | 50,000           | 5,000,000        | $29.00     |

Defined in `config/plans.js`. Pricing constants (per-call and per-token
costs) are in `config/pricing.js`.

## Setup — run on a clean machine

**Prerequisites:** Node.js (v22.5+ for built-in `node:sqlite`; tested on v24).

1. Clone the repo and install dependencies:
   ```
   npm install
   ```
2. Copy `.env.example` to `.env`:
   ```
   cp .env.example .env
   ```
3. Seed test tenants:
   ```
   npm run seed
   ```
4. Start the server:
   ```
   npm start
   ```
5. Test the flow:
   ```
   curl http://localhost:3000/usage?tenantId=1
   node test-webhook.js 1
   node test-forged-webhook.js
   ```
   See `EVIDENCE.md` for the exact commands used to prove idempotency, quota
   enforcement, Stripe sync, and cost calculation.

## Limitations

- No real Stripe account (Pakistan is unsupported by Stripe) — Checkout and
  events are mocked as described above, but verification/dedup logic is
  production-real.
- No invoicing, proration, or overage billing — explicitly out of core scope.
- Pricing constants are illustrative, not tied to any specific provider's
  current published rates.
- No automated test suite (Jest/Supertest) — manual curl/script-based
  testing was used instead, documented in `EVIDENCE.md`.
