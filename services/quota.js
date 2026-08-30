const plans = require('../config/plans');

function currentMonthStart() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
    .toISOString()
    .replace('T', ' ')
    .slice(0, 19);
}

function getMonthlyUsage(db, tenantId) {
  const monthStart = currentMonthStart();

  const apiCalls = db.prepare(`
    SELECT COALESCE(SUM(quantity), 0) AS total
    FROM usage_events
    WHERE tenant_id = ? AND type = 'api_call' AND created_at >= ?
  `).get(tenantId, monthStart).total;

  const tokenRow = db.prepare(`
    SELECT
      COALESCE(SUM(input_tokens), 0) AS input,
      COALESCE(SUM(cached_input_tokens), 0) AS cached_input,
      COALESCE(SUM(output_tokens), 0) AS output,
      COALESCE(SUM(reasoning_tokens), 0) AS reasoning
    FROM usage_events
    WHERE tenant_id = ? AND type = 'ai_tokens' AND created_at >= ?
  `).get(tenantId, monthStart);

  const totalTokens = tokenRow.input + tokenRow.cached_input + tokenRow.output + tokenRow.reasoning;

  return { apiCalls, tokens: tokenRow, totalTokens };
}

// Boundary rule: at exactly the limit, the request that would PUSH usage
// over the limit is rejected — the Nth call (equal to the limit) is allowed,
// the (N+1)th is not. Free plan -> 402 (must upgrade). Pro plan -> 429
// (rate exceeded, resets next cycle).
function checkQuota(db, tenant, type, requestedQty) {
  const plan = plans[tenant.plan];
  const usage = getMonthlyUsage(db, tenant.id);

  const current = type === 'api_call' ? usage.apiCalls : usage.totalTokens;
  const limit = type === 'api_call' ? plan.api_calls : plan.ai_tokens;
  const projected = current + requestedQty;

  if (projected > limit) {
    const label = type === 'api_call' ? 'API calls' : 'AI tokens';
    if (tenant.plan === 'free') {
      return {
        allowed: false,
        status: 402,
        message: `Free plan limit of ${limit} ${label}/month reached (${current} used). Upgrade to Pro to continue.`
      };
    }
    return {
      allowed: false,
      status: 429,
      message: `Pro plan limit of ${limit} ${label}/month exceeded (${current} used). Quota resets next billing cycle.`
    };
  }

  return { allowed: true };
}

module.exports = { getMonthlyUsage, checkQuota, currentMonthStart };
