import { auth } from './firebase';

export class AiAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiAuthError';
  }
}

/**
 * Calls a protected backend AI endpoint with the current user's Firebase ID token.
 * Automatically refreshes the token once on HTTP 401 before returning the response.
 */
export async function fetchWithFirebaseAuth(
  url: string,
  init: RequestInit,
  lang: 'ms' | 'en' = 'en',
): Promise<Response> {
  const user = auth.currentUser;
  if (!user) {
    throw new AiAuthError(
      lang === 'en'
        ? 'Please sign in to use AI features.'
        : 'Sila log masuk untuk menggunakan ciri AI.',
    );
  }

  let token: string;
  try {
    token = await user.getIdToken();
  } catch {
    throw new AiAuthError(
      lang === 'en'
        ? 'Could not verify your session. Please sign in again.'
        : 'Tidak dapat mengesahkan sesi anda. Sila log masuk semula.',
    );
  }

  const sendRequest = async (idToken: string) => {
    const headers = new Headers(init.headers);
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    headers.set('Authorization', `Bearer ${idToken}`);
    return fetch(url, { ...init, headers });
  };

  let resp = await sendRequest(token);
  if (resp.status === 401) {
    try {
      const refreshedToken = await user.getIdToken(true);
      resp = await sendRequest(refreshedToken);
    } catch {
      // Return original 401 response so caller displays the clear session message
    }
  }
  return resp;
}
