const db = require('./db');

const insert = db.prepare('INSERT INTO tenants (name, plan) VALUES (?, ?)');
const freeTenant = insert.run('Acme Free Co', 'free');
const proTenant = insert.run('Acme Pro Co', 'pro');

console.log(`Seeded tenant ${freeTenant.lastInsertRowid}: Acme Free Co (free plan)`);
console.log(`Seeded tenant ${proTenant.lastInsertRowid}: Acme Pro Co (pro plan)`);
