# Build Log — AI usage

This project was built with Claude (Anthropic) as a pair-programming assistant.
Logged honestly per the capstone's ground rules.

## Where AI helped
- Scaffolding the full layer structure (`routes/`, `services/`, `config/`,
  `jobs/`) and the initial schema in `migrations/001_init.sql`.
- Writing the first draft of the idempotency logic in `services/meter.js`,
  including the UNIQUE-constraint race-condition fallback.
- Writing the quota boundary logic (`services/quota.js`) and the 402-vs-429
  branching.
- Writing the AI-token cost formula in `services/cost.js`.
- Writing `test-webhook.js` / `test-forged-webhook.js` using Stripe's
  `generateTestHeaderString()` utility — I didn't know this function existed
  before this project; it's what makes local, account-free webhook testing
  possible.
- Drafting `README.md`, `DESIGN.md`, and this file's structure.

## Where AI was wrong / had to be corrected
- The first dependency choice was `better-sqlite3`, which requires compiling
  native C++ code. On my Windows machine this failed because I don't have
  Visual Studio's C++ build tools installed, and installing them just for
  one package felt like overkill. We switched to `node:sqlite` — a module
  built into Node itself — which needed no native compilation at all. Same
  SQL API, zero setup pain.
- I had to point out that a `dotenv` startup log line
  (`◇ injected env (3) from .env // tip: ...`) looked suspicious — it turned
  out to be a real but self-promotional "tip" the package's own author
  added, not a security issue, but the AI didn't proactively flag it. We
  suppressed it with the documented `{ quiet: true }` option.

## What I changed / verified myself
- I ran every command from the brief's evaluation probes (idempotency,
  quota boundary, Stripe checkout/webhook flow, forged signature, cost
  calculation) myself, on my own machine, and cross-checked the cost
  calculation by hand against the pinned pricing constants in
  `config/pricing.js` before trusting the number in `EVIDENCE.md`.
- I can explain any part of `services/meter.js`, `services/quota.js`, or
  `routes/webhooks.js` if asked — these are the three files that carry the
  actual correctness guarantees this capstone is graded on.
