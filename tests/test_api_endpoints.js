import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { saveEnquiry } from '../api/invest.js';
import { GET as getPublicSlots, updateSlotsState } from '../api/invest-slots.js';

// Never send test submissions to a configured store or mail provider.
for (const key of ['BLOB_READ_WRITE_TOKEN','RESEND_API_KEY','ADMIN_TOKEN','NOTIFY_EMAIL']) delete process.env[key];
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
  const taken = { '15k': 1, '25k': 2, '50k': 0, '100k': 2 };
  const state = await getSlotsState(async () => ({ taken }));
  assert.equal(state.totalSlots, 22);
  assert.equal(state.totalRemaining, 17);
  for (const [key, total] of Object.entries(TOTAL_SLOTS)) {
    assert.equal(state.slots[key].remaining, total - taken[key]);
  }
  const fail = async () => { throw new Error('simulated outage'); };
  for (const read of [fail, async () => null, async () => ({}),
    async () => ({taken: {...taken, '15k': 11}}), async () => ({taken: {'15k': 1}})]) {
    const result = await getSlotsState(read);
    assert.equal(result.ok, false);
    assert.equal(result.totalRemaining, undefined);
  }
  let writes = 0;
  await assert.rejects(updateSlotsState(taken, fail, async () => { writes++; }));
  assert.equal(writes, 0);
  assert.equal((await getPublicSlots()).status, 503);
  assert.equal((await wireCoordsPost(makeReq('/api/wire-coords', {}, 'https://invalid.example'))).status, 403);
  for (const verified of [false, true]) {
    const response = await wireCoordsPost(makeReq('/api/wire-coords', {verified, elapsed: 3000}));
    assert.equal(response.status, 410);
    assert.deepEqual(await response.json(), {ok:false, error:'payments_paused'});
  }
  const enquiry = {kind:'enquiry', name:'Test User', email:'test@example.com', country:'IN',
    message:'Question about product plans', requestId: randomUUID(), elapsed:3000};
  for (const body of [{tier:'15k'}, {...enquiry, utr:'example'}, {...enquiry, amount:100}]) {
    assert.equal((await investPost(makeReq('/api/invest',body))).status, 410);
  }
  const keys = [];
  const network = {country:'GB'};
  let saved, notice;
  const store = async (key, record) => { keys.push(key); if (keys.length === 1) throw new Error(); saved = record; };
  const alert = async (subject, metadata) => { notice = metadata; return true; };
  const receipt = await saveEnquiry(enquiry, network, store, alert);
  assert.equal(receipt.status, 201);
  assert.equal(saved.taxResidence,'IN');
  assert.equal(saved.networkCountry,'GB');
  assert.equal(saved.status,'enquiry_received');
  assert.equal(keys.length,2);
  assert.equal(keys[0],keys[1]);
  assert.equal(saved.id, (await receipt.json()).id);
  assert.equal(saved.id, notice.Reference);
  const failed = await saveEnquiry(enquiry, network, fail, alert);
  assert.equal(failed.status, 503);
  assert.equal((await failed.json()).id, saved.id);
  assert.deepEqual(notice, {Reference:saved.id, Status:'not_saved'});
  assert.equal((await saveEnquiry(enquiry, network, store, fail)).status,201);
  assert.equal((await saveEnquiry({...enquiry, message:'x'.repeat(2001)}, network, store, fail)).status,400);
  const contact = message => contactPost(makeReq('/api/contact', {name:'Test User',email:'test@example.com',message,elapsed:3000}));
  assert.equal((await contact('a'.repeat(4000))).status,503);
  const tooLong = await contact('a'.repeat(4001));
  assert.equal(tooLong.status,400);
  assert.equal((await tooLong.json()).error,'message_too_long');
  // Test honest 503 failure when storage & email both unavailable in isolated local run
  for (const [name, fn, payload] of [
    ['invest', investPost, enquiry],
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
