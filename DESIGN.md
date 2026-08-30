# Design Document — Usage Metering & Billing Engine

## Problem
SaaS backends need to answer three questions for every tenant: how much have they
used, what does that cost, and have they hit their plan's limit? This service
answers all three, safely under retries and concurrent requests.

## Data model
- **tenants** — one row per customer org. Holds `plan` (`free`/`pro`),
  `subscription_status`, and Stripe identifiers. All usage and billing state
  is scoped to a tenant via `tenant_id` foreign keys — tenants never see each
  other's data.
- **usage_events** — one row per billable action. A `UNIQUE(tenant_id, idempotency_key)`
  constraint is the mechanism that makes metering exactly-once: a retried
  request with the same key cannot insert a second row.
- **processed_webhook_events** — one row per Stripe event `id` actually applied.
  A `UNIQUE` constraint on `stripe_event_id` makes webhook processing
  idempotent the same way usage metering is.

## API surface
| Method | Path              | Purpose                                              |
|--------|-------------------|-------------------------------------------------------|
| POST   | `/generate`       | Billable action. Requires `Idempotency-Key` header.   |
| GET    | `/usage`          | Rollup: used / limit / cost for a tenant this month.  |
| POST   | `/checkout`       | Creates a (mocked) Stripe Checkout session.           |
| POST   | `/webhooks/stripe`| Verifies signature, dedupes, syncs tenant plan.       |

## Idempotency strategy
1. On `POST /generate`, look up `(tenant_id, idempotency_key)` first.
2. If found: return the original event's response, unchanged. No quota check
   is re-run — the action already happened once.
3. If not found: check quota, then `INSERT`. The `UNIQUE` constraint is a
   safety net against a race between two concurrent identical requests —
   if the insert fails on the constraint, the code re-reads and returns the
   winning row instead of erroring.

Webhooks follow the identical pattern against `processed_webhook_events`.

## Layer sketch
```
routes/       → HTTP boundary: parse, validate, status codes
services/     → business logic: meter, quota, cost — no HTTP knowledge
db.js         → persistence: SQLite, migrations run at startup
config/       → pinned constants: plan quotas, pricing
jobs/         → background work: usage-threshold alerts, off the request path
```

## Explicit non-goal
No invoicing, proration, or overage billing in the core build — usage past
quota is rejected (402/429), not billed as overage. These are documented
stretch goals, not part of the correctness contract this capstone is graded on.
