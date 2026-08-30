// Plan quotas — monthly allowances per tenant.
// Documented here and in README.md as the single source of truth.
module.exports = {
  free: {
    api_calls: 1000,
    ai_tokens: 100000,
    price_cents: 0
  },
  pro: {
    api_calls: 50000,
    ai_tokens: 5000000,
    price_cents: 2900 // $29.00/month
  }
};
