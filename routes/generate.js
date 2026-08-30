const express = require('express');
const db = require('../db');
const { recordUsage, findByIdempotencyKey, toEventJson } = require('../services/meter');
const { checkQuota } = require('../services/quota');

const router = express.Router();
router.use(express.json());

router.post('/generate', (req, res) => {
  const idempotencyKey = req.header('Idempotency-Key');
  if (!idempotencyKey) {
    return res.status(400).json({ error: 'Idempotency-Key header is required' });
  }

  const { tenantId, type, quantity, tokens } = req.body;
  if (!tenantId || !type) {
    return res.status(400).json({ error: 'tenantId and type are required' });
  }
  if (!['api_call', 'ai_tokens'].includes(type)) {
    return res.status(400).json({ error: "type must be 'api_call' or 'ai_tokens'" });
  }

  const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(Number(tenantId));
  if (!tenant) {
    return res.status(404).json({ error: `Tenant ${tenantId} not found` });
  }

  // Idempotency check FIRST: a replay of an already-recorded action returns
  // the original result untouched — no re-checking quota, no new row.
  const existing = findByIdempotencyKey(db, tenant.id, idempotencyKey);
  if (existing) {
    return res.status(201).json({ event: toEventJson(existing), duplicate: true });
  }

  const requestedQty = type === 'ai_tokens'
    ? (tokens?.input || 0) + (tokens?.cached_input || 0) + (tokens?.output || 0) + (tokens?.reasoning || 0)
    : (quantity || 1);

  if (type === 'ai_tokens' && requestedQty === 0) {
    return res.status(400).json({ error: 'tokens must include at least one non-zero token count' });
  }

  const quotaCheck = checkQuota(db, tenant, type, requestedQty);
  if (!quotaCheck.allowed) {
    return res.status(quotaCheck.status).json({ error: quotaCheck.message });
  }

  const { event } = recordUsage(db, { tenantId: tenant.id, idempotencyKey, type, quantity, tokens });
  res.status(201).json({ event: toEventJson(event), duplicate: false });
});

module.exports = router;
