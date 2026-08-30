# Evidence

All output below was captured by actually running the server and sending
these exact requests. Reproduce with `npm install && npm run seed && npm start`,
then run the curl/script commands shown.

## Metering — exactly-once under retries

Same `Idempotency-Key: abc-123`, sent twice:

```
--- First call ---
{"event":{"id":1,"tenant_id":1,"type":"api_call","quantity":1,...},"duplicate":false}
STATUS:201

--- Second call, SAME key ---
{"event":{"id":1,"tenant_id":1,"type":"api_call","quantity":1,...},"duplicate":true}
STATUS:201
```

Both responses reference `"id":1` — no second row was created. The second
response mirrors the first (same event, same status), as required.

## Quota — boundary honesty (Free plan → 402)

Tenant 1 (free, 1000 api_calls/month limit) driven to exactly 1000, then one more:

```
--- Bulk call bringing total to exactly 1000 ---
{"event":{"id":2,...,"quantity":999,...},"duplicate":false}
STATUS:201

--- GET /usage ---
{"api_calls":{"used":1000,"limit":1000}, ... "cost_cents":500}

--- The 1001st call ---
{"error":"Free plan limit of 1000 API calls/month reached (1000 used). Upgrade to Pro to continue."}
STATUS:402
```

The call that lands exactly on the limit (1000) succeeds; the next one is
rejected with a clear message.

## Quota — Pro plan (429, not 402)

```
{"error":"Pro plan limit of 50000 API calls/month exceeded (0 used). Quota resets next billing cycle."}
STATUS:429
```

Same over-limit condition, different plan → different status code and message,
as the brief requires.

## Validation — clean 4xx, never a 500

```
Missing Idempotency-Key:
{"error":"Idempotency-Key header is required"} STATUS:400

Invalid type:
{"error":"type must be 'api_call' or 'ai_tokens'"} STATUS:400

Unknown tenant:
{"error":"Tenant 999 not found"} STATUS:404
```

## Cost calculation — AI token pricing rules

Recorded for tenant 2 (Pro): 1,000,000 input tokens, 1,000,000 cached input
tokens, 500,000 output tokens, 500,000 reasoning tokens.

```
{"ai_tokens":{"used":3000000,...},"cost_cents":1375,
 "cost_breakdown_cents":{"api_calls":0,"input_tokens":250,
 "cached_input_tokens":125,"output_and_reasoning_tokens":1000}}
```

Manual check against `config/pricing.js` constants:
- input: 1,000,000 / 1,000,000 × 250¢ = **250¢**
- cached input: 1,000,000 / 1,000,000 × 125¢ = **125¢** (cheaper than fresh input, as required)
- output + reasoning combined: 1,000,000 / 1,000,000 × 1000¢ = **1000¢** (reasoning billed at the output rate, not summed separately)
- **Total: 250 + 125 + 1000 = 1375¢** — matches the API response exactly.

## Stripe — Checkout → webhook flips Free → Pro

```
--- Before ---
plan: free

--- POST /checkout ---
{"id":"cs_test_mock_...","object":"checkout.session","mode":"subscription",
 "status":"open","customer":"cus_test_mock_1","client_reference_id":"1",...}
STATUS:200

--- Real signed webhook sent via test-webhook.js (checkout.session.completed) ---
Status: 200
{"received":true}

--- After ---
{"tenant":"Acme Free Co","plan":"pro","api_calls":{"limit":50000},
 "ai_tokens":{"limit":5000000},...}
```

Plan flipped from `free` to `pro` and limits updated after a genuinely
signature-verified webhook — `stripe.webhooks.constructEvent()` ran the same
verification it would run against a real Stripe account.

## Stripe — forged signature rejected

```
$ node test-forged-webhook.js
Status: 400 (expect 400)
{"error":"Webhook signature verification failed: No signatures found matching
 the expected signature for payload. ..."}
```

## Stripe — replayed event processed once

Same event `id: evt_fixed_replay_001` sent twice:

```
First send status: 200 {"received":true}
Replay status: 200 {"received":true,"duplicate":true}
```

The tenant's `subscription_status` was updated once; the replay is
acknowledged but makes no further change (checked via `processed_webhook_events`
UNIQUE constraint on `stripe_event_id`).

## Background job — usage alerts

```
$ node -e "require('./jobs/usageAlertJob').runUsageAlertJob()"
[usage-alert] Tenant 2 (Acme Pro Co) has reached 84% of quota.
```

Manually invoked after pushing tenant 2 to 4,200,000 / 5,000,000 tokens (84%),
confirming the 80% threshold alert fires correctly. In normal operation this
job runs automatically every 60 seconds via `startUsageAlertJob()` in `index.js`.
