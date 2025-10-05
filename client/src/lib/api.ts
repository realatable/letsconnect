export async function api(path: string, opts: RequestInit = {}) {
  const id =
    localStorage.getItem('clientId') ||
    sessionStorage.getItem('clientId') ||
    (document.cookie.match(/(?:^|;\s*)clientId=([^;]+)/)?.[1] ?? '');
  const headers = new Headers(opts.headers || {});
  if (id) headers.set('X-Client-Id', id);
  if (!headers.has('Content-Type') && opts.body && !(opts.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(path, { ...opts, headers, cache: 'no-store' });
}
