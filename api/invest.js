// An enquiry is not an application, an agreement, a payment or a booking.
import { EMAIL_RE, hashOf, json, looksLikeBot, meta, notify, rateLimited, readJson, savePrivate } from './_lib.js';

export const paused = () => json(410, { ok: false, error: 'payments_paused' }, { 'Cache-Control': 'no-store' });

export async function POST(request) {
  const [data, error] = await readJson(request);
  if (error) return error;
  // An old transfer page treats any success response as a confirmed allocation.
  if (data?.kind !== 'enquiry' || ['utr', 'tier', 'amount', 'currency'].some(k => k in data)) return paused();
  if (!Number.isFinite(data.elapsed) || looksLikeBot(data)) return json(400, { ok: false, error: 'check_form' });
  try {
    if (await rateLimited(request, 'invest')) return json(429, { ok: false, error: 'too_many_requests' }, { 'Retry-After': '60' });
  } catch {
    return json(503, { ok: false, error: 'temporarily_unavailable' });
  }
  return saveEnquiry(data, meta(request));
}

export async function saveEnquiry(data, network, store = savePrivate, alert = notify) {
  const name = String(data.name ?? '').trim();
  const email = String(data.email ?? '').trim().toLowerCase();
  const country = String(data.country ?? '').trim();
  const message = String(data.message ?? '').trim();
  const requestId = String(data.requestId ?? '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId) || name.length < 2 || name.length > 120 ||
      email.length > 254 || !EMAIL_RE.test(email) || country.length > 80 || message.length < 10 || message.length > 2000) {
    return json(400, { ok: false, error: 'check_form' });
  }
  const id = hashOf(JSON.stringify([requestId, email, name, country, message]));
  const record = {
    id, name, email, taxResidence: country || null, networkCountry: network.country || null,
    message, status: 'enquiry_received', createdAt: new Date().toISOString()
  };
  // Retries reuse a single object, even across midnight. A mail alone is never a receipt.
  const key = 'invest/enquiry-' + id + '.json';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await store(key, record);
      break;
    } catch {
      if (attempt === 0) continue;
      console.error('[enquiry] persistence failed', id);
      await alert('Enquiry needs attention', { Reference: id, Status: 'not_saved' }).catch(() => {});
      return json(503, { ok: false, error: 'storage_unavailable', id });
    }
  }
  await alert('AI Brain enquiry ' + id, {
    Reference: id, Name: name, Email: email, TaxResidence: country || 'Not provided', Message: message
  }).catch(() => {});
  return json(201, { ok: true, id, status: record.status });
}

export const GET = paused;
