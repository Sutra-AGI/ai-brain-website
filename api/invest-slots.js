// Existing private ledger remains available to the admin dashboard only.
import { json, readPrivate, savePrivate } from './_lib.js';

export const TOTAL_SLOTS = { '15k': 10, '25k': 6, '50k': 4, '100k': 2 };
const LEDGER_BLOB = 'invest-ledger/slots.json';
const unavailable = () => ({ ok: false, error: 'ledger_unavailable' });

export async function getSlotsState(read = readPrivate) {
  let ledger;
  try { ledger = await read(LEDGER_BLOB, { strict: true }); }
  catch { return unavailable(); }
  if (!ledger) return { ok: false, error: 'ledger_uninitialized' };
  const slots = {};
  let totalSlots = 0, totalBooked = 0;
  for (const [tier, total] of Object.entries(TOTAL_SLOTS)) {
    const taken = ledger.taken?.[tier];
    if (!Number.isInteger(taken) || taken < 0 || taken > total) return unavailable();
    totalSlots += total;
    totalBooked += taken;
    slots[tier] = { total, taken, remaining: total - taken, locked: taken === total };
  }
  return { ok: true, slots, totalSlots, totalBooked, totalRemaining: totalSlots - totalBooked };
}

export async function updateSlotsState(input, read = readPrivate, save = savePrivate) {
  const previous = await getSlotsState(read);
  if (!previous.ok && previous.error !== 'ledger_uninitialized') throw new Error(previous.error);
  const taken = {};
  for (const [k, max] of Object.entries(TOTAL_SLOTS)) {
    if (!Number.isInteger(input?.[k]) || input[k] < 0 || input[k] > max) throw new Error('invalid_count');
    taken[k] = input[k];
  }
  const lastUpdated = new Date().toISOString();
  await save(LEDGER_BLOB, { taken, lastUpdated });
  return { lastUpdated, slots: await getSlotsState(read) };
}

export async function GET() {
  return json(503, { ok: false, error: 'allocations_paused' }, { 'Cache-Control': 'no-store' });
}
