const express = require('express');
const db = require('../db');
const plans = require('../config/plans');
const { getMonthlyUsage } = require('../services/quota');
const { calculateCost } = require('../services/cost');

const router = express.Router();

router.get('/usage', (req, res) => {
  const tenantId = Number(req.query.tenantId);
  if (!tenantId) {
    return res.status(400).json({ error: 'tenantId query parameter is required' });
  }

  const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(tenantId);
  if (!tenant) {
    return res.status(404).json({ error: `Tenant ${tenantId} not found` });
  }

  const usage = getMonthlyUsage(db, tenant.id);
  const plan = plans[tenant.plan];
  const cost = calculateCost(usage);

  res.json({
    tenant: tenant.name,
    plan: tenant.plan,
    subscription_status: tenant.subscription_status,
    api_calls: { used: usage.apiCalls, limit: plan.api_calls },
    ai_tokens: {
      used: usage.totalTokens,
      limit: plan.ai_tokens,
      breakdown: usage.tokens
    },
    cost_cents: cost.total_cents,
    cost_breakdown_cents: cost.breakdown_cents
  });
});

module.exports = router;
