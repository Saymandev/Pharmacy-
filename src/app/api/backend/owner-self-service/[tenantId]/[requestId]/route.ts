import {cookies} from 'next/headers';
import {isSameOriginRequest} from '@/lib/server/request-security';
import {ownerPasswordConfirmationTarget} from '@/lib/server/owner-password-confirm-policy';

type Params = {params: Promise<{tenantId: string; requestId: string}>};
const headers = {'Cache-Control': 'no-store'};
const fail = (status: number, message: string) =>
  Response.json({success: false, message}, {status, headers});

export async function POST(request: Request, {params}: Params) {
  const {tenantId, requestId} = await params;
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(tenantId) ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(requestId)) {
    return fail(404, 'Transfer not found.');
  }
  const identityTarget = ownerPasswordConfirmationTarget(requestId);
  if (!identityTarget) return fail(404, 'Owner transfer unavailable.');
  if (!isSameOriginRequest(request)) return fail(403, 'Request origin could not be verified.');
  if (new URL(request.url).search || request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    return fail(422, 'Invalid transfer request.');
  }
  const access = (await cookies()).get('pharmacy_access')?.value;
  if (!access) return fail(401, 'Sign in again.');
  let body: string;
  try {
    body = await request.text();
    if (Buffer.byteLength(body) > 1024) return fail(422, 'Invalid transfer request.');
  } catch {
    return fail(422, 'Invalid transfer request.');
  }
  const target = new URL(identityTarget);
  target.pathname = target.pathname.replace(/\/owner-transfers\/[^/]+\/password-confirm$/, '/owner-self-service/' + tenantId + '/' + requestId);
  try {
    const result = await fetch(target, {
      method: 'POST',
      headers: {Authorization: `Bearer ${access}`, Accept: 'application/json', 'Content-Type': 'application/json'},
      body,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)]),
    });
    return new Response(result.body, {
      status: result.status,
      headers: {...headers, 'Content-Type': 'application/json'},
    });
  } catch {
    return fail(502, 'Identity service unavailable.');
  }
}
