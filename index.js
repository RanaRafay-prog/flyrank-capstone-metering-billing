require('dotenv').config({ quiet: true });
const express = require('express');
const generateRouter = require('./routes/generate');
const usageRouter = require('./routes/usage');
const checkoutRouter = require('./routes/checkout');
const webhooksRouter = require('./routes/webhooks');
const { startUsageAlertJob } = require('./jobs/usageAlertJob');
const db = require('./db');

const app = express();

// Webhooks route needs the RAW body for Stripe signature verification,
// so it's mounted before any global express.json() middleware.
app.use('/webhooks', webhooksRouter);

app.use(generateRouter);
app.use(usageRouter);
app.use(checkoutRouter);

app.get('/', (req, res) => {
  res.json({ name: 'Usage Metering & Billing Engine', version: '1.0' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  startUsageAlertJob(db);
});
