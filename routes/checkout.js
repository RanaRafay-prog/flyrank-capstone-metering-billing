const express = require('express');
const crypto = require('crypto');
const db = require('../db');

const router = express.Router();
router.use(express.json());

// Stripe does not support account creation from Pakistan (see README.md
// "Limitations"). Checkout session creation is therefore mocked here — it
// returns an object in the EXACT shape Stripe's real API would return, but
// makes no live API call. Webhook signature verification and deduplication
// in routes/webhooks.js are fully real, not mocked.
router.post('/checkout', (req, res) => {
  const { tenantId } = req.body;
  if (!tenantId) {
    return res.status(400).json({ error: 'tenantId is required' });
  }

  const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(Number(tenantId));
  if (!tenant) {
    return res.status(404).json({ error: `Tenant ${tenantId} not found` });
  }

  const sessionId = `cs_test_mock_${crypto.randomUUID()}`;
  const customerId = tenant.stripe_customer_id || `cus_test_mock_${tenant.id}`;

  const session = {
    id: sessionId,
    object: 'checkout.session',
    mode: 'subscription',
    status: 'open',
    payment_status: 'unpaid',
    customer: customerId,
    client_reference_id: String(tenant.id),
    metadata: { tenantId: String(tenant.id) },
    url: `https://checkout.stripe.com/mock/${sessionId}`
  };

  res.status(200).json(session);
});

module.exports = router;
