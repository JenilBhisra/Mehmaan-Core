import { coreServiceOrigin } from './config';

type Scope = { kind: string; id: string };

export async function coreService(path: string, scope: Scope, signal?: AbortSignal,
  mutation?: { actor: string; body: string; subject?: string; audience?: string }, timeout = 8000) {
  const token = process.env.MEHMAAN_CORE_SERVICE_TOKEN;
  const origin = coreServiceOrigin();
  if (!origin || !token) {
    throw new Error('CORE service endpoint unavailable.');
  }
  const url = new URL(path, origin);
  if (url.origin !== origin.origin) throw new Error('Invalid CORE service path.');
  return fetch(url, {
    headers: { authorization: 'Bearer ' + token, 'x-core-kind': scope.kind, 'x-core-scope': scope.id,
      ...(mutation && { 'content-type': 'application/json', 'x-core-actor': mutation.actor,
        'x-core-subject': mutation.subject ?? '', 'x-core-audience': mutation.audience ?? '' }) },
    ...(mutation && { method: 'POST', body: mutation.body }),
    redirect: 'error', cache: 'no-store', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout),
  });
}
