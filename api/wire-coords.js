// The former transfer flow is retired. Stale clients must not receive instructions.
import { json, methodNotAllowed, readJson } from './_lib.js';

export async function POST(request) {
  const [, error] = await readJson(request);
  if (error) return error;
  return json(410, { ok: false, error: 'payments_paused' }, { 'Cache-Control': 'no-store' });
}
export const GET = methodNotAllowed;
