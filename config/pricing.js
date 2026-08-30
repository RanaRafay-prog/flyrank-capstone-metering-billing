// Pricing constants — illustrative, not tied to any specific provider's
// current published rates. Pinned here so EVIDENCE.md can prove exact totals.
//
// Token pricing rules encoded:
//   - cached input tokens are cheaper than fresh input tokens
//   - reasoning tokens bill at the OUTPUT rate, not a separate category
//   - categories are priced independently, never summed at the same rate
module.exports = {
  api_call_cost_cents: 0.5, // per API call

  tokens: {
    input_per_million_cents: 250,        // $2.50 / 1M fresh input tokens
    cached_input_per_million_cents: 125, // $1.25 / 1M cached input tokens (50% of fresh)
    output_per_million_cents: 1000       // $10.00 / 1M output tokens (reasoning tokens use this rate too)
  }
};
