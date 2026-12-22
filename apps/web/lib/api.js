// Thin wrapper around fetch. Keeps the access token in memory (not localStorage),
// sends cookies for refresh, and normalises error shapes from the API.
let accessToken = null;

export function setAccessToken(token) {
  accessToken = token;
}

export async function apiFetch(path, options = {}) {
  const headers = { ...(options.body ? { 'content-type': 'application/json' } : {}), ...options.headers };
  if (accessToken) headers.authorization = `Bearer ${accessToken}`;
  const response = await fetch(`/api${path}`, { ...options, headers, credentials: 'include' });
  const isJson = (response.headers.get('content-type') ?? '').includes('application/json');
  const body = isJson ? await response.json() : null;
  if (!response.ok) {
    const error = new Error(body?.error?.message ?? `Request failed (${response.status})`);
    error.status = response.status;
    error.code = body?.error?.code;
    throw error;
  }
  return body;
}
