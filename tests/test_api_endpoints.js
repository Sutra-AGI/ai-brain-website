import { getSlotsState, TOTAL_SLOTS } from '../api/invest-slots.js';
import { POST as wireCoordsPost } from '../api/wire-coords.js';
import { POST as investPost } from '../api/invest.js';
import { POST as waitlistPost } from '../api/waitlist.js';
import { POST as contactPost } from '../api/contact.js';
import { POST as adminPost } from '../api/admin.js';

function makeReq(path, body, origin = 'https://aibrainstartup.com', headers = {}) {
  return new Request(`https://aibrainstartup.com${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin, ...headers },
    body: JSON.stringify(body),
  });
}

async function test() {
  console.log('Testing api/invest-slots.js logic...');
  const state = await getSlotsState();
  if (!state.ok) throw new Error('State ok is false');
  if (state.totalSlots !== 22) throw new Error(`Expected 22 total slots, got ${state.totalSlots}`);
  if (state.valuationCapUSD !== 4000000) throw new Error('Expected 4M valuation cap');
  if (state.targetRoundUSD !== 700000) throw new Error('Expected 700K target');
  for (const tier of Object.keys(TOTAL_SLOTS)) {
    if (!state.slots[tier]) throw new Error(`Missing tier ${tier}`);
    if (state.slots[tier].total !== TOTAL_SLOTS[tier]) throw new Error(`Mismatch in tier total for ${tier}`);
  }

  // Test POST /api/wire-coords origin and verification gates
  const badOriginRes = await wireCoordsPost(makeReq('/api/wire-coords', { verified: true, elapsed: 1000 }, 'https://evil.example'));
  if (badOriginRes.status !== 403) throw new Error(`Expected 403 on bad origin, got ${badOriginRes.status}`);

  const unverifiedRes = await wireCoordsPost(makeReq('/api/wire-coords', { verified: false, elapsed: 1000 }));
  if (unverifiedRes.status !== 400) throw new Error(`Expected 400 on unverified request, got ${unverifiedRes.status}`);

  const okWireRes = await wireCoordsPost(makeReq('/api/wire-coords', { verified: true, elapsed: 1200 }));
  const wireBody = await okWireRes.json();
  if (okWireRes.status !== 200 || !wireBody.ok || wireBody.accountNumber !== '40318275832') {
    throw new Error('Expected valid wire coordinates on verified same-origin request');
  }

  // Test honest 503 failure when storage & email both unavailable in isolated local run
  for (const [name, fn, payload] of [
    ['invest', investPost, { name: 'Test Investor', email: 'investor@example.com', tier: '50k', amount: '50,000', elapsed: 3000 }],
    ['waitlist', waitlistPost, { email: 'dev@example.com', role: 'developer', elapsed: 3000 }],
    ['contact', contactPost, { name: 'Dev User', email: 'dev@example.com', message: 'Testing delivery integrity check', elapsed: 3000 }],
  ]) {
    const res = await fn(makeReq(`/api/${name}`, payload));
    if (res.status !== 503) throw new Error(`Expected honest 503 for ${name} when both Blob and Resend are unconfigured, got ${res.status}`);
  }

  // Test POST /api/admin auth guard
  const adminRes = await adminPost(makeReq('/api/admin', { type: 'slots', taken: {} }));
  if (![401, 503].includes(adminRes.status)) throw new Error(`Expected 401/503 on unauthenticated POST /api/admin, got ${adminRes.status}`);

  console.log('✓ All API security & integrity tests passed!');
}

test().catch(err => {
  console.error('API Test Error:', err);
  process.exit(1);
});
