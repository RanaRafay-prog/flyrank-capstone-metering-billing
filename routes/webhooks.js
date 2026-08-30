const express = require('express');
const Stripe = require('stripe');
const db = require('../db');

const router = express.Router();
const stripe = Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_mock_placeholder');
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_mock_placeholder';

// Stripe requires the RAW request body (not JSON-parsed) to verify the
// signature — that's why this route uses express.raw() instead of
// express.json(). This is genuinely real signature verification: the same
// stripe.webhooks.constructEvent() call that runs against a live account.
// Only the event SOURCE is simulated (see test-webhook.js).
router.post('/stripe', express.raw({ type: 'application/json' }), (req, res) => {
  const signature = req.headers['stripe-signature'];

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, signature, webhookSecret);
  } catch (err) {
    return res.status(400).json({ error: `Webhook signature verification failed: ${err.message}` });
  }

  // Dedup: UNIQUE(stripe_event_id) means a replayed event is a no-op.
  try {
    db.prepare('INSERT INTO processed_webhook_events (stripe_event_id, type) VALUES (?, ?)')
      .run(event.id, event.type);
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(200).json({ received: true, duplicate: true });
    }
    throw err;
  }

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      const tenantId = Number(session.client_reference_id || session.metadata?.tenantId);
      db.prepare(`
        UPDATE tenants
        SET plan = 'pro', subscription_status = 'active', stripe_customer_id = ?, stripe_subscription_id = ?
        WHERE id = ?
      `).run(session.customer, session.subscription || `sub_test_mock_${tenantId}`, tenantId);
      break;
    }
    case 'customer.subscription.updated': {
      const sub = event.data.object;
      const tenantId = Number(sub.metadata?.tenantId);
      db.prepare('UPDATE tenants SET subscription_status = ? WHERE id = ?').run(sub.status, tenantId);
      break;
    }
    case 'customer.subscription.deleted': {
      const sub = event.data.object;
      const tenantId = Number(sub.metadata?.tenantId);
      db.prepare(`UPDATE tenants SET plan = 'free', subscription_status = 'canceled' WHERE id = ?`).run(tenantId);
      break;
    }
    default:
      // Unhandled event types are acknowledged, not errors.
      break;
  }

  res.status(200).json({ received: true });
});

module.exports = router;
