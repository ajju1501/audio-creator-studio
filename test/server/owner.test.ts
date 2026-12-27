import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MemoryUsage, reserveSpend, setUsageStore } from '../../lib/server/usage';

test('the owner has no visitor cap, but still stops at the daily total', async (t) => {
  const before = { ...process.env };
  t.after(() => { process.env = before; });
  Object.assign(process.env, { DAILY_SPEND_CAP_RUPEES: '100', VISITOR_DAILY_CAP_RUPEES: '25', OWNER_NETWORKS: '203.0.113.7, 2001:db8:1:2' });
  setUsageStore(new MemoryUsage());
  await reserveSpend('203.0.113.7', 40);
  await reserveSpend('2001:db8:1:2', 40);
  await assert.rejects(reserveSpend('203.0.113.8', 19.9).then(() => reserveSpend('203.0.113.8', 6)), /share|budget/);
  await assert.rejects(reserveSpend('203.0.113.7', 30), /budget is used up/);
  process.env.OWNER_NETWORKS = 'unknown,';
  setUsageStore(new MemoryUsage());
  await assert.rejects(reserveSpend('unknown', 26), /your share/);
  await assert.rejects(reserveSpend('', 26), /your share/);
});
