import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient, type FetchLike } from '../src';

function mockFetch(status: number, body: unknown) {
  return vi.fn<FetchLike>(async () => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  }));
}

describe('createApiClient', () => {
  it('sends JSON with the bearer token and parses the response', async () => {
    const fetch = mockFetch(200, { round: 1 });
    const api = createApiClient({ baseUrl: 'https://x.test/api', getToken: async () => 'tok', fetch });

    await expect(api.submitGuess({ stateToken: 't' }, 'a')).resolves.toEqual({ round: 1 });
    expect(fetch).toHaveBeenCalledWith('https://x.test/api/games/guess', {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json', authorization: 'Bearer tok' },
      body: JSON.stringify({ stateToken: 't', key: 'a' }),
    });
  });

  it('omits the token for guests and for the username check', async () => {
    const getToken = vi.fn(async () => 'tok');
    const fetch = mockFetch(200, { available: true });
    const api = createApiClient({ baseUrl: 'https://x.test/api/', getToken, fetch });

    await api.checkUsername('a b');
    expect(getToken).not.toHaveBeenCalled();
    expect(fetch.mock.calls[0]![0]).toBe('https://x.test/api/users/check-username?username=a%20b');
    expect(fetch.mock.calls[0]![1].headers).toEqual({ accept: 'application/json' });

    const guest = createApiClient({ baseUrl: 'https://x.test/api/', getToken: async () => null, fetch });
    await guest.getLeaderboard();
    expect(fetch.mock.calls[1]![1].headers).not.toHaveProperty('authorization');
  });

  it('throws ApiError with the server code and body', async () => {
    const api = createApiClient({ baseUrl: 'https://x.test/api/', fetch: mockFetch(409, { error: 'TOO_EARLY', status: 'active' }) });
    const err = await api.reportTimeout({ sessionId: 's' }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 409, code: 'TOO_EARLY', body: { error: 'TOO_EARLY', status: 'active' } });
  });

  it('maps network failures to status 0', async () => {
    const fetch = vi.fn<FetchLike>(async () => {
      throw new TypeError('Network request failed');
    });
    const err = await createApiClient({ baseUrl: 'https://x.test/api/', fetch }).getMe().catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 0, code: undefined });
  });
});
