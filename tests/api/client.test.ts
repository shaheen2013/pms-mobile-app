import { describe, expect, jest, test } from '@jest/globals';
import { ApiError, createApiClient, type ApiFetch, type ApiOperation } from '@/lib/api/client';
import { response } from './fixtures';

const operation: ApiOperation = { method: 'GET', path: '/units/{unit_id}/tasks/{id}/' };
const path = { unit_id: '1', id: '2' };
function setup(reply = response()) {
  const fetcher = jest.fn<ApiFetch>().mockResolvedValue(reply);
  return { fetcher, client: createApiClient({ baseUrl: 'https://test.invalid/v1/', fetch: fetcher }) };
}

describe('request boundaries and concurrent failures', () => {
  test.each(['../other?admin=true#x', 'দল/এক +&', 'a%2Fb', '//other.invalid'])('encodes a hostile path segment: %s', async id => {
    const { client, fetcher } = setup();
    await client.request(operation, { path: { ...path, id } });
    expect(fetcher.mock.calls[0][0]).toBe(`https://test.invalid/v1/units/1/tasks/${encodeURIComponent(id)}/`);
  });
  test.each(['', '.', '..'])('rejects unsafe/empty path: %s', async id => {
    const { client, fetcher } = setup();
    await expect(client.request(operation, { path: { ...path, id } })).rejects.toMatchObject({ kind: 'configuration' });
    expect(fetcher).not.toHaveBeenCalled();
  });
  test('preserves false/zero, omits absent query, and repeats multi arrays', async () => {
    const { client, fetcher } = setup();
    await client.request({ ...operation, parameters: [{ in: 'query', name: 'ids', collectionFormat: 'multi' }] }, { path, query: { page: 0, done: false, absent: undefined, empty: null, ids: ['a&b','c+d'] } });
    const url = new URL(String(fetcher.mock.calls[0][0]));
    expect(url.searchParams.get('page')).toBe('0');
    expect(url.searchParams.get('done')).toBe('false');
    expect(url.searchParams.has('absent')).toBe(false);
    expect(url.searchParams.has('empty')).toBe(false);
    expect(url.searchParams.getAll('ids')).toEqual(['a&b','c+d']);
  });
  test.each([NaN, Infinity, -Infinity])('rejects non-finite query %s', async page => {
    const { client, fetcher } = setup();
    await expect(client.request(operation, { path, query: { page } })).rejects.toMatchObject({ kind: 'configuration' });
    expect(fetcher).not.toHaveBeenCalled();
  });
  test('malformed JSON in a successful response has a distinct error', async () => {
    await expect(setup(response(200, '{bad')).client.request(operation, { path })).rejects.toMatchObject({ kind: 'response', status: 200 });
  });
  test('empty 204 does not parse a response body', async () => {
    const reply = response(204);
    reply.text = jest.fn<Response['text']>();
    await expect(setup(reply).client.request(operation, { path })).resolves.toBeUndefined();
    expect(reply.text).not.toHaveBeenCalled();
  });
  test('server HTML errors preserve HTTP status without exposing content in the message', async () => {
    const error = await setup(response(502, '<html>private</html>', 'text/html')).client.request(operation, { path }).catch(e => e as ApiError);
    expect(error).toMatchObject({ kind: 'http', status: 502 });
    expect((error as ApiError).message).not.toContain('private');
  });
  test('multipart native file parts retain fields without a hardcoded boundary', async () => {
    const form = new FormData();
    form.append('caption', 'ঢাকা');
    const { client, fetcher } = setup();
    await client.request({ method: 'POST', path: '/upload/', consumes: ['multipart/form-data'], parameters: [{ name: 'caption', in: 'formData', required: true }] }, { body: form });
    expect(fetcher.mock.calls[0][1]?.body).toBe(form);
    expect(fetcher.mock.calls[0][1]?.headers).not.toHaveProperty('Content-Type');
  });
  test('URL-encoded forms escape reserved characters', async () => {
    const { client, fetcher } = setup();
    await client.request({ method: 'POST', path: '/form/', consumes: ['application/x-www-form-urlencoded'] }, { body: { email: 'a+b@example.com', active: false } });
    expect(new URLSearchParams(fetcher.mock.calls[0][1]?.body as string).get('email')).toBe('a+b@example.com');
  });
  test('pre-cancelled calls never fetch', async () => {
    const { client, fetcher } = setup();
    const controller = new AbortController(); controller.abort();
    await expect(client.request(operation, { path, signal: controller.signal })).rejects.toMatchObject({ kind: 'cancelled' });
    expect(fetcher).not.toHaveBeenCalled();
  });
  test('cancelling one concurrent request leaves the other unaffected', async () => {
    const fetcher = jest.fn<ApiFetch>().mockImplementation((_url, init) => new Promise((resolve, reject) => {
      init!.signal!.addEventListener('abort', () => reject(new Error('cancel')));
      if (fetcher.mock.calls.length === 2) resolve(response());
    }));
    const client = createApiClient({ baseUrl: 'https://test.invalid', fetch: fetcher });
    const controller = new AbortController();
    const first = client.request(operation, { path, signal: controller.signal });
    const second = client.request(operation, { path });
    const cancelled = expect(first).rejects.toMatchObject({ kind: 'cancelled' });
    controller.abort();
    await cancelled;
    await expect(second).resolves.toEqual({ fixture: true });
  });
  test('reads the latest token on every request, including after sign-out', async () => {
    let token: string | undefined = 'first';
    const fetcher = jest.fn<ApiFetch>().mockResolvedValue(response());
    const client = createApiClient({ baseUrl: 'https://test.invalid', fetch: fetcher, getAccessToken: () => token });
    await client.request(operation, { path });
    token = undefined;
    await client.request(operation, { path });
    expect(fetcher.mock.calls[0][1]?.headers).toHaveProperty('Authorization', 'Bearer first');
    expect(fetcher.mock.calls[1][1]?.headers).not.toHaveProperty('Authorization');
  });

  test('single-flight refreshes on concurrent 401s and retries once', async () => {
    let token = 'expired';
    let refreshCalls = 0;
    const fetcher = jest.fn<ApiFetch>().mockImplementation(async (_url, init) => {
      const auth = (init?.headers as Record<string, string>)?.Authorization;
      if (auth === 'Bearer expired') return response(401, '{"detail":"expired"}');
      return response(200, '{"ok":true}');
    });

    const client = createApiClient({
      baseUrl: 'https://test.invalid',
      fetch: fetcher,
      getAccessToken: () => token,
      refreshAccessToken: async () => {
        refreshCalls += 1;
        token = 'fresh';
        return token;
      },
    });

    const [a, b] = await Promise.all([
      client.request(operation, { path }),
      client.request(operation, { path }),
    ]);
    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
    expect(refreshCalls).toBe(1);
  });

  test('parses DRF fieldErrors on 400 responses', async () => {
    const error = await setup(response(400, '{"email":["Enter a valid email."]}'))
      .client.request(operation, { path })
      .catch(e => e as ApiError);
    expect((error as ApiError).fieldErrors).toEqual({ email: ['Enter a valid email.'] });
  });
});
