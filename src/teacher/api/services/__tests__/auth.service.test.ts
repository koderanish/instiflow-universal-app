import { createAuthService } from '../auth.service';
import { ApiClient } from '../../client';
import type { SessionTokenProvider } from '../../client';

function makeClient(): {
  client: ApiClient;
  requests: { path: string; body: unknown; init?: RequestInit }[];
} {
  const requests: { path: string; body: unknown; init?: RequestInit }[] = [];
  const tokens: SessionTokenProvider = {
    getAccessToken: async () => 'access-1',
    getRefreshToken: async () => null,
    storeTokens: async () => undefined,
    clearTokens: async () => undefined,
  };
  const client = new ApiClient({ baseUrl: 'https://api.test', tokens });
  // Intercept at the HTTP boundary to assert the real wire contract.
  (client as unknown as { execute: unknown }).execute = async (
    options: { path: string; body?: unknown },
    _auth: boolean,
  ) => {
    requests.push({ path: options.path, body: options.body });
    return {
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: true,
          data: {
            user: {
              id: 1,
              email: 't@school.test',
              full_name: 'T',
              roles: ['teacher'],
              institution_id: 1,
              institution: null,
              employee: null,
              teacher: null,
            },
            token: 'jwt',
            refreshToken: 'r',
          },
        }),
    } as unknown as Response;
  };
  return { client, requests };
}

describe('auth service (real backend contract)', () => {
  it('always sends the compiled school_code (DMPS), ignoring any caller value', async () => {
    const { client, requests } = makeClient();
    const service = createAuthService(client);

    const response = await service.login({
      email: 'teacher@school.test',
      password: 'secret',
      schoolCode: 'IFS001',
    });

    expect(requests).toHaveLength(1);
    expect(requests[0]?.path).toBe('/auth/login');
    expect(requests[0]?.body).toEqual({
      email: 'teacher@school.test',
      password: 'secret',
      school_code: 'DMPS',
    });
    expect(response.user.roles).toContain('teacher');
    expect(response.token).toBe('jwt');
  });

  it('sends school_code DMPS even when the caller does not provide one', async () => {
    const { client, requests } = makeClient();
    const service = createAuthService(client);

    await service.login({ email: 'teacher@school.test', password: 'secret' });

    expect(requests[0]?.body).toEqual({
      email: 'teacher@school.test',
      password: 'secret',
      school_code: 'DMPS',
    });
  });

  it('targets the real refresh and logout endpoints', async () => {
    const { client, requests } = makeClient();
    const service = createAuthService(client);

    await service.logout();
    await service.refresh('refresh-token');

    expect(requests.map((request) => request.path)).toEqual(['/auth/logout', '/auth/refresh']);
    expect(requests[1]?.body).toEqual({ refreshToken: 'refresh-token' });
  });
});
