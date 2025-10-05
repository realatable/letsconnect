import { getClientId } from './queryClient';

export async function api(path: string, opts: RequestInit = {}) {
  const headers = new Headers(opts.headers || {});
  headers.set('X-Client-Id', getClientId());
  if (!headers.has('Content-Type') && opts.body && !(opts.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(path, { ...opts, headers, cache: 'no-store' });
}
