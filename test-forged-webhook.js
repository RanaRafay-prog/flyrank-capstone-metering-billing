// Sends a webhook payload with a BAD signature (wrong secret) to prove
// the endpoint actually verifies signatures rather than trusting any input.
require('dotenv').config({ quiet: true });
const Stripe = require('stripe');

const stripe = Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_mock_placeholder');
const wrongSecret = 'whsec_this_is_the_wrong_secret';

async function main() {
  const port = process.env.PORT || 3000;

  const eventPayload = {
    id: `evt_forged_${Date.now()}`,
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: `cs_forged_${Date.now()}`,
        client_reference_id: '1',
        customer: 'cus_forged',
        subscription: 'sub_forged'
      }
    }
  };

  const payload = JSON.stringify(eventPayload);
  // Signed with the WRONG secret — the receiving server's real secret won't match.
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret: wrongSecret });

  const res = await fetch(`http://localhost:${port}/webhooks/stripe`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Stripe-Signature': header
    },
    body: payload
  });

  console.log(`Status: ${res.status} (expect 400)`);
  console.log(await res.text());
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
