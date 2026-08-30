// Exactly-once usage metering.
// The UNIQUE(tenant_id, idempotency_key) constraint in the schema is the
// real guarantee; this function just makes the API pleasant to call and
// handles the race where two identical requests hit the DB at once.

function recordUsage(db, { tenantId, idempotencyKey, type, quantity, tokens }) {
  const insert = db.prepare(`
    INSERT INTO usage_events
      (tenant_id, idempotency_key, type, quantity, input_tokens, cached_input_tokens, output_tokens, reasoning_tokens)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  try {
    const result = insert.run(
      tenantId,
      idempotencyKey,
      type,
      quantity || 1,
      tokens?.input || 0,
      tokens?.cached_input || 0,
      tokens?.output || 0,
      tokens?.reasoning || 0
    );
    const row = db.prepare('SELECT * FROM usage_events WHERE id = ?').get(result.lastInsertRowid);
    return { event: row, duplicate: false };
  } catch (err) {
    // Race condition: another request with the same idempotency key won.
    // Return that winning row instead of erroring — same outcome as if
    // we'd found it on the initial lookup.
    if (String(err.message).includes('UNIQUE')) {
      const existing = db.prepare(
        'SELECT * FROM usage_events WHERE tenant_id = ? AND idempotency_key = ?'
      ).get(tenantId, idempotencyKey);
      return { event: existing, duplicate: true };
    }
    throw err;
  }
}

function findByIdempotencyKey(db, tenantId, idempotencyKey) {
  return db.prepare(
    'SELECT * FROM usage_events WHERE tenant_id = ? AND idempotency_key = ?'
  ).get(tenantId, idempotencyKey);
}

function toEventJson(row) {
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    type: row.type,
    quantity: row.quantity,
    tokens: {
      input: row.input_tokens,
      cached_input: row.cached_input_tokens,
      output: row.output_tokens,
      reasoning: row.reasoning_tokens
    },
    created_at: row.created_at
  };
}

module.exports = { recordUsage, findByIdempotencyKey, toEventJson };
