// POST /api/wire-coords — serves verified settlement bank wire coordinates after user accreditation confirmation.
// Keeps sensitive banking numbers out of static HTML to block passive scraper indexing.
import { json, methodNotAllowed, rateLimited, readJson } from './_lib.js';

const WIRE_COORDS = {
  ok: true,
  bank: 'STATE BANK OF INDIA (SBI)',
  routing: 'CENTRAL SWIFT ROUTING',
  beneficiary: 'BHOJA RAM CHOUDHARY',
  proprietorRole: 'Proprietor, AI BRAIN STARTUPS',
  accountNumber: '40318275832',
  ifsc: 'SBIN0015203',
  swift: 'SBININBB',
  forexHub: 'SBININBB154',
  branchAddress: 'State Bank of India, Hotel New Raj, Mahaveer Nagar, Barmer, Rajasthan — 344001, India',
  branchCopy: 'State Bank of India, Hotel New Raj, Mahaveer Nagar, Barmer, Rajasthan 344001',
  purposeCode: 'P0802',
  purposeLabel: 'P0802 (Software & AI Tech R&D)',
};

export async function POST(request) {
  const [data, err] = await readJson(request);
  if (err) return err;

  if (data?.company) return json(403, { ok: false, error: 'forbidden' });
  if (data?.verified !== true) return json(400, { ok: false, error: 'verification_required' });

  if (data?.elapsed !== undefined && data?.elapsed !== null) {
    const elapsed = Number(data.elapsed);
    if (!Number.isFinite(elapsed) || elapsed < 250) {
      return json(400, { ok: false, error: 'verification_too_fast' });
    }
  }

  try {
    if (await rateLimited(request, 'wire-coords')) {
      return json(429, { ok: false, error: 'too_many_requests' }, { 'Retry-After': '60' });
    }
  } catch (e) {
    console.error('[wire-coords] rate-limit check failed', e);
  }

  return json(200, WIRE_COORDS);
}

export const GET = methodNotAllowed;
