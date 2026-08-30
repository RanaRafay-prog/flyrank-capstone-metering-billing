// Generates a REAL, validly-signed Stripe webhook event locally using
// Stripe's own stripe.webhooks.generateTestHeaderString() utility, then
// sends it to our own /webhooks/stripe endpoint. The receiving endpoint's
// stripe.webhooks.constructEvent() call verifies this exactly as it would
// verify an event that actually came from Stripe's servers.
require('dotenv').config({ quiet: true });
const Stripe = require('stripe');

const stripe = Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_mock_placeholder');
const secret = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_mock_placeholder';

async function main() {
  const tenantId = process.argv[2] || '1';
  const port = process.env.PORT || 3000;

  const eventPayload = {
    id: `evt_test_${Date.now()}`,
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: `cs_test_${Date.now()}`,
        object: 'checkout.session',
        client_reference_id: tenantId,
        customer: `cus_test_${tenantId}`,
        subscription: `sub_test_${tenantId}`,
        metadata: { tenantId }
      }
    }
  };

  const payload = JSON.stringify(eventPayload);
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret });

  const res = await fetch(`http://localhost:${port}/webhooks/stripe`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Stripe-Signature': header
    },
    body: payload
  });

  console.log(`Status: ${res.status}`);
  console.log(await res.text());
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
