// Requests to the server. Adds the login token and renews it when it is too old.

/** A problem with a short code, for example "locked" or "offline". Screens translate the code. */
export class ApiError extends Error {
  constructor(status, code, details = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Fails if the server does not answer in time. A slow village internet must not block the shop. */
function withTimeout(promise, milliseconds) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new ApiError(0, 'offline')), milliseconds);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Address with search parameters. Empty ones are left out. */
function withQuery(path, query = {}) {
  const parts = Object.entries(query)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([name, value]) => `${name}=${encodeURIComponent(value)}`);
  return parts.length > 0 ? `${path}?${parts.join('&')}` : path;
}

/** Reads the answer. An error answer looks like {"error": code, ...}. */
async function readAnswer(answer, asFile) {
  if (answer.ok && asFile) return answer.blob();
  const text = await answer.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // A page from a proxy, not from our server.
    throw new ApiError(answer.status, 'server');
  }
  if (answer.ok) return data;
  const { error = 'server', ...details } = data ?? {};
  throw new ApiError(answer.status, error, details);
}

/**
 * Creates the only object that talks to the server.
 * `tokens` has get() and setAccess(token); `onLoggedOut` runs when the login is no longer valid.
 */
export function createApi({ baseUrl, fetch, tokens, onLoggedOut }) {
  let renewing = null;

  /** One request without any repeats. */
  async function send(method, path, { body, form, query, asFile, timeout = 20000 }, token) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body) headers['Content-Type'] = 'application/json';
    const options = { method, headers, body: form ?? (body ? JSON.stringify(body) : undefined) };
    let answer;
    try {
      answer = await withTimeout(fetch(`${baseUrl}/api${withQuery(path, query)}`, options), timeout);
    } catch {
      throw new ApiError(0, 'offline');
    }
    return readAnswer(answer, asFile);
  }

  /** Gets a new short-lived token. Many requests at once share one renewal. */
  async function renewToken() {
    const { refresh } = tokens.get();
    if (!renewing) {
      renewing = send('POST', '/auth/refresh', { body: { refresh_token: refresh } })
        .then((answer) => {
          tokens.setAccess(answer.access_token);
          return answer.access_token;
        })
        .finally(() => { renewing = null; });
    }
    try {
      return await renewing;
    } catch (error) {
      if (error.status === 401) onLoggedOut();
      throw error;
    }
  }

  /** Sends a request with the token and repeats it once if the token was too old. */
  async function request(method, path, options = {}) {
    const { access, refresh } = tokens.get();
    try {
      return await send(method, path, options, access);
    } catch (error) {
      if (error.status !== 401 || !refresh) throw error;
    }
    return send(method, path, options, await renewToken());
  }

  return {
    request,
    get: (path, query) => request('GET', path, { query }),
    post: (path, body, options) => request('POST', path, { body, ...options }),
    put: (path, body) => request('PUT', path, { body }),
    patch: (path, body) => request('PATCH', path, { body }),
    remove: (path) => request('DELETE', path),
  };
}
