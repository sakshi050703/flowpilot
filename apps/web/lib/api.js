let accessToken = null;

export function setAccessToken(token) {
  accessToken = token;
}

export function getAccessToken() {
  return accessToken;
}

async function request(path, options) {
  const headers = { ...(options.body ? { 'content-type': 'application/json' } : {}), ...options.headers };
  if (accessToken) headers.authorization = `Bearer ${accessToken}`;
  const response = await fetch(`/api${path}`, { ...options, headers, credentials: 'include' });
  const isJson = (response.headers.get('content-type') ?? '').includes('application/json');
  const body = isJson ? await response.json() : null;
  return { response, body };
}

export async function refreshSession() {
  try {
    const { response, body } = await request('/auth/refresh', { method: 'POST' });
    if (!response.ok) return false;
    setAccessToken(body.accessToken);
    return true;
  } catch {
    return false;
  }
}

export async function apiFetch(path, options = {}) {
  let { response, body } = await request(path, options);
  if (response.status === 401 && !options.retried) {
    const refreshed = await refreshSession();
    if (refreshed) ({ response, body } = await request(path, { ...options, retried: true }));
  }
  if (!response.ok) {
    const error = new Error(body?.error?.message ?? `Request failed (${response.status})`);
    error.status = response.status;
    error.code = body?.error?.code;
    throw error;
  }
  return body;
}

export async function login(email, password) {
  const body = await apiFetch('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  setAccessToken(body.accessToken);
  return body.user;
}

export async function signup(email, password, name) {
  const body = await apiFetch('/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email, password, name }),
  });
  setAccessToken(body.accessToken);
  return body.user;
}

export async function logout() {
  await apiFetch('/auth/logout', { method: 'POST' });
  setAccessToken(null);
}
