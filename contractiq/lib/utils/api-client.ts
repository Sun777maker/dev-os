import { friendlyMessage } from './error-messages';

export class ClientApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'ClientApiError';
  }
}

export async function apiFetch<T>(input: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (typeof init?.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let res: Response;
  try {
    res = await fetch(input, { ...init, headers });
  } catch {
    throw new ClientApiError('NETWORK_ERROR', 'Check your connection and try again.', 0);
  }

  if (res.status === 204) return undefined as T;

  if (!res.ok) {
    let code = 'INTERNAL_ERROR';
    let message: string | undefined;
    try {
      const body = (await res.json()) as { error?: { code?: string; message?: string } };
      if (body?.error?.code) code = body.error.code;
      message = body?.error?.message;
    } catch {
      // Non-JSON error page (for example a platform timeout): keep the generic code.
    }
    // Only an expired or missing session sends the user to sign in. Other 401s, such as
    // INVALID_CREDENTIALS from the login form, are shown where they happened.
    if (res.status === 401 && code === 'UNAUTHORIZED' && typeof window !== 'undefined') {
      window.location.href = '/login?next=' + encodeURIComponent(window.location.pathname);
    }
    const retryAfter = Number(res.headers.get('Retry-After'));
    throw new ClientApiError(
      code,
      friendlyMessage(code, message),
      res.status,
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
    );
  }

  try {
    return (await res.json()) as T;
  } catch {
    throw new ClientApiError('INTERNAL_ERROR', friendlyMessage('INTERNAL_ERROR'), res.status);
  }
}

export function errorMessageOf(err: unknown): string {
  if (err instanceof ClientApiError) return err.message;
  return friendlyMessage('INTERNAL_ERROR');
}
