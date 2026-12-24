import { ApiClient, ApiError } from '../client';
import type { SessionTokenProvider } from '../client';
import type { TokenPair } from '@teacher/types/auth';

const OK_TOKENS: TokenPair = { token: 'new-access', refreshToken: 'new-refresh' };

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  } as unknown as Response;
}

function makeTokens(overrides: Partial<SessionTokenProvider> = {}): SessionTokenProvider & {
  stored: TokenPair[];
  cleared: number;
} {
  const state: { stored: TokenPair[]; cleared: number } = { stored: [], cleared: 0 };
  return {
    stored: state.stored,
    get cleared() {
      return state.cleared;
    },
    getAccessToken: jest.fn(async () => 'access-1'),
    getRefreshToken: jest.fn(async () => 'refresh-1'),
    storeTokens: jest.fn(async (tokens: TokenPair) => {
      state.stored.push(tokens);
    }),
    clearTokens: jest.fn(async () => {
      state.cleared += 1;
    }),
    ...overrides,
  };
}

describe('ApiClient', () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('unwraps the backend success envelope', async () => {
    globalThis.fetch = jest.fn(async () =>
      jsonResponse(200, { success: true, data: { id: 1, name: 'Class 1' } }),
    );
    const client = new ApiClient({ baseUrl: 'https://api.test', tokens: makeTokens() });

    await expect(client.get<{ id: number; name: string }>('/classes')).resolves.toEqual({
      id: 1,
      name: 'Class 1',
    });
  });

  it('normalizes backend errors into ApiError with the real status and requiresInstitution flag', async () => {
    globalThis.fetch = jest.fn(async () =>
      jsonResponse(409, {
        error: 'Multiple accounts found',
        requires_institution: true,
      }),
    );
    const client = new ApiClient({ baseUrl: 'https://api.test', tokens: makeTokens() });

    const error = await client.post('/auth/login', {}).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(409);
    expect((error as ApiError).requiresInstitution).toBe(true);
  });

  it('maps network failures to a retryable network_error', async () => {
    globalThis.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    const client = new ApiClient({ baseUrl: 'https://api.test', tokens: makeTokens() });

    const error = await client.get('/classes').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe('network_error');
    expect((error as ApiError).canRetry).toBe(true);
  });

  it('maps timeouts to a timeout error', async () => {
    globalThis.fetch = jest.fn(
      async (_url: string | URL | RequestInfo, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        }),
    ) as unknown as typeof fetch;
    const client = new ApiClient({ baseUrl: 'https://api.test', tokens: makeTokens() });

    const error = await client
      .get('/classes', undefined, { timeoutMs: 20 })
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe('timeout');
  });

  it('refreshes the token once on 401 and retries the original request', async () => {
    const fetchMock = jest.fn(async (_url: string, init?: RequestInit) => {
      const auth = new Headers(init?.headers).get('Authorization');
      if (!auth) {
        return jsonResponse(200, { success: true, data: OK_TOKENS });
      }
      if (auth === 'Bearer access-1') {
        return jsonResponse(401, { error: 'Invalid or expired token' });
      }
      return jsonResponse(200, { success: true, data: { ok: true } });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    // Mutable token store mirroring SecureStore: after refresh, the access
    // token provider returns the NEW token for the retried request.
    let accessToken: string | null = 'access-1';
    const tokens = makeTokens({
      getAccessToken: jest.fn(async () => accessToken),
      storeTokens: jest.fn(async (stored: TokenPair) => {
        accessToken = stored.token;
        tokens.stored.push(stored);
      }),
    });
    const client = new ApiClient({ baseUrl: 'https://api.test', tokens });

    await expect(client.get('/classes')).resolves.toEqual({ ok: true });
    expect(tokens.stored).toEqual([OK_TOKENS]);
  });

  it('clears the session when refresh fails and throws a 401', async () => {
    globalThis.fetch = jest.fn(async () => jsonResponse(401, { error: 'Invalid or expired token' }));
    const tokens = makeTokens();
    const onSessionExpired = jest.fn();
    const client = new ApiClient({ baseUrl: 'https://api.test', tokens, onSessionExpired });

    const error = await client.get('/classes').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(401);
    expect(tokens.cleared).toBe(1);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  describe('refresh failures', () => {
    function refreshScenario(refreshReplies: (() => Promise<Response>)[]) {
      let refreshCalls = 0;
      const fetchMock = jest.fn(async (url: string | URL | RequestInfo) => {
        if (String(url).endsWith('/auth/refresh')) {
          const reply = refreshReplies[Math.min(refreshCalls, refreshReplies.length - 1)];
          refreshCalls += 1;
          return (reply as () => Promise<Response>)();
        }
        return jsonResponse(401, { error: 'Invalid or expired token' });
      });
      globalThis.fetch = fetchMock as unknown as typeof fetch;
      const tokens = makeTokens();
      const onSessionExpired = jest.fn();
      const client = new ApiClient({
        baseUrl: 'https://api.test',
        tokens,
        onSessionExpired,
        refreshRetryDelayMs: 0,
      });
      return { client, tokens, onSessionExpired, refreshCalls: () => refreshCalls };
    }

    it('treats a 403 from refresh as session expiry', async () => {
      const { client, tokens, onSessionExpired } = refreshScenario([async () => jsonResponse(403, {})]);

      const error = await client.get('/classes').catch((caught: unknown) => caught);
      expect((error as ApiError).status).toBe(401);
      expect(tokens.cleared).toBe(1);
      expect(onSessionExpired).toHaveBeenCalledTimes(1);
    });

    it('keeps the session on a network error, retrying once', async () => {
      const { client, tokens, onSessionExpired, refreshCalls } = refreshScenario([
        async () => {
          throw new TypeError('Network request failed');
        },
      ]);

      const error = await client.get('/classes').catch((caught: unknown) => caught);
      expect((error as ApiError).isNetworkError).toBe(true);
      expect(refreshCalls()).toBe(2);
      expect(tokens.cleared).toBe(0);
      expect(onSessionExpired).not.toHaveBeenCalled();
    });

    it.each([500, 503, 429])('keeps the session on a %i from refresh and surfaces it', async (status) => {
      const { client, tokens, onSessionExpired, refreshCalls } = refreshScenario([
        async () => jsonResponse(status, { error: 'later' }),
      ]);

      const error = await client.get('/classes').catch((caught: unknown) => caught);
      expect((error as ApiError).status).toBe(status);
      expect(refreshCalls()).toBe(2);
      expect(tokens.cleared).toBe(0);
      expect(onSessionExpired).not.toHaveBeenCalled();
    });

    it('recovers when the retry of a transient refresh failure succeeds', async () => {
      const { client, tokens, refreshCalls } = refreshScenario([
        async () => jsonResponse(503, {}),
        async () => jsonResponse(200, { success: true, data: OK_TOKENS }),
      ]);

      // The retried request still gets 401 from the mock, which is surfaced as-is.
      const error = await client.get('/classes').catch((caught: unknown) => caught);
      expect(refreshCalls()).toBe(2);
      expect(tokens.stored).toEqual([OK_TOKENS]);
      expect((error as ApiError).status).toBe(401);
      expect(tokens.cleared).toBe(0);
    });
  });

  it('sends query params, skipping null and undefined values', async () => {
    const fetchMock = jest.fn(async (_url: string | URL | RequestInfo) =>
      jsonResponse(200, { success: true, data: [] }),
    ) as jest.Mock & { mock: { calls: [string | URL | RequestInfo, RequestInit?][] } };
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const client = new ApiClient({ baseUrl: 'https://api.test/', tokens: makeTokens() });

    await client.get('/notices', { status: 'published', category: undefined, priority: null });

    const firstCall = fetchMock.mock.calls[0];
    expect(String(firstCall?.[0] ?? '')).toBe('https://api.test/notices?status=published');
  });

  it('treats a 304 on GET as success with no body (conditional revalidation)', async () => {
    globalThis.fetch = jest.fn(async () => ({
      ok: false,
      status: 304,
      text: async () => '',
    })) as unknown as typeof fetch;
    const client = new ApiClient({ baseUrl: 'https://api.test', tokens: makeTokens() });

    await expect(client.get('/timetable')).resolves.toBeUndefined();
  });

  it('still rejects a 304 on non-GET methods', async () => {
    globalThis.fetch = jest.fn(async () => ({
      ok: false,
      status: 304,
      text: async () => '',
    })) as unknown as typeof fetch;
    const client = new ApiClient({ baseUrl: 'https://api.test', tokens: makeTokens() });

    const error = await client.post('/class-logs', {}).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(304);
  });
});
