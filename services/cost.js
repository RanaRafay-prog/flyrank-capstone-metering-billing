const pricing = require('../config/pricing');

// Encodes the three token pricing rules from the brief:
//   1. cached input tokens are cheaper than fresh input tokens
//   2. reasoning tokens bill at the OUTPUT rate, not a separate category
//   3. categories are priced independently, never summed at the same rate
// Returns total cost in integer cents (money is never stored as a float).
function calculateCost(usage) {
  const apiCostCents = usage.apiCalls * pricing.api_call_cost_cents;

  const inputCostCents = (usage.tokens.input / 1_000_000) * pricing.tokens.input_per_million_cents;
  const cachedInputCostCents = (usage.tokens.cached_input / 1_000_000) * pricing.tokens.cached_input_per_million_cents;
  // reasoning tokens bill as output — same rate, same bucket
  const outputCostCents = ((usage.tokens.output + usage.tokens.reasoning) / 1_000_000) * pricing.tokens.output_per_million_cents;

  const totalCents = apiCostCents + inputCostCents + cachedInputCostCents + outputCostCents;

  return {
    total_cents: Math.round(totalCents),
    breakdown_cents: {
      api_calls: Math.round(apiCostCents),
      input_tokens: Math.round(inputCostCents),
      cached_input_tokens: Math.round(cachedInputCostCents),
      output_and_reasoning_tokens: Math.round(outputCostCents)
    }
  };
}

module.exports = { calculateCost };
