// Background job: periodically checks every tenant's usage against their
// plan quota and logs an alert at 80% and 100%. Runs off the request path
// so a slow scan never blocks a billable API call.
//
// Retries: a single tenant failing to compute doesn't kill the batch — each
// tenant is wrapped individually, and the job itself is re-scheduled on an
// interval regardless of whether the previous run succeeded or threw.

const db = require('../db');
const plans = require('../config/plans');
const { getMonthlyUsage } = require('../services/quota');

function runUsageAlertJob() {
  let tenants;
  try {
    tenants = db.prepare('SELECT * FROM tenants').all();
  } catch (err) {
    console.error(`[usage-alert-job] FAILED to load tenants: ${err.message}`);
    return;
  }

  for (const tenant of tenants) {
    try {
      const plan = plans[tenant.plan];
      const usage = getMonthlyUsage(db, tenant.id);
      const apiPct = plan.api_calls > 0 ? (usage.apiCalls / plan.api_calls) * 100 : 0;
      const tokenPct = plan.ai_tokens > 0 ? (usage.totalTokens / plan.ai_tokens) * 100 : 0;
      const worstPct = Math.max(apiPct, tokenPct);

      if (worstPct >= 100) {
        console.log(`[usage-alert] Tenant ${tenant.id} (${tenant.name}) is AT/OVER quota (${worstPct.toFixed(0)}%).`);
      } else if (worstPct >= 80) {
        console.log(`[usage-alert] Tenant ${tenant.id} (${tenant.name}) has reached ${worstPct.toFixed(0)}% of quota.`);
      }
    } catch (err) {
      // One tenant's failure doesn't stop the rest of the batch.
      console.error(`[usage-alert-job] FAILED for tenant ${tenant.id}: ${err.message}`);
    }
  }
}

function startUsageAlertJob(dbHandle, intervalMs = 60000) {
  runUsageAlertJob(); // run once at boot
  return setInterval(runUsageAlertJob, intervalMs);
}

module.exports = { runUsageAlertJob, startUsageAlertJob };
