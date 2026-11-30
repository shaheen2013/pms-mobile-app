import { describe, expect, jest, test } from '@jest/globals';
import { createApiClient, type ApiFetch } from '@/lib/api/client';
import { fixture, operations, response, schema } from './fixtures';

describe('imported API reference', () => {
  test('retains all method/path identities and resolvable schemas', () => {
    expect(operations).toHaveLength(1217);
    expect(Object.keys(schema.paths)).toHaveLength(851);
    expect(new Set(operations.map(o => o.key)).size).toBe(1217);
    const refs = JSON.stringify(schema).matchAll(/"\$ref":"#\/definitions\/([^" ]+)"/g);
    for (const [, name] of refs) expect(schema.definitions[name]).toBeDefined();
  });

  test('records source gaps rather than inventing a backend contract', () => {
    expect(operations.filter(o => !Object.keys(o.responses).length).map(o => o.key)).toEqual([
      'DELETE /business-unit/{unit_id}/{board_id}/columns/{column_id}/tasks/{task_id}/comments/{comment_id}/delete/',
      'DELETE /business-unit/{unit_id}/{board_id}/columns/{column_id}/tasks/{task_id}/delete/',
    ]);
    const ids = operations.map(o => o.operationId);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toHaveLength(2);
  });
});

describe.each(operations)('$key', (operation) => {
  const successes = Object.keys(operation.responses).filter(code => /^2\d\d$/.test(code)).map(Number);
  test.each(successes.length ? successes : [204])('success %i: method, encoding, authorization and response', async (status) => {
    const fetcher = jest.fn<ApiFetch>().mockResolvedValue(response(status));
    const client = createApiClient({ baseUrl: 'https://test.invalid', fetch: fetcher, getAccessToken: () => 'test-only-token' });
    const options = fixture(operation);
    const result = await client.request(operation, options);
    expect(result).toEqual(status === 204 ? undefined : { fixture: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [address, init] = fetcher.mock.calls[0];
    const url = new URL(String(address));
    const expectedPath = operation.path.replace(/\{([^}]+)\}/g, (_, name: string) => encodeURIComponent(String(options.path![name])));
    expect(url.origin).toBe('https://test.invalid');
    expect(url.pathname).toBe(expectedPath);
    expect(init?.method).toBe(operation.method);
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer test-only-token' });
    for (const [name, value] of Object.entries(options.query!)) expect(url.searchParams.get(name)).toBe(String(value));
    if (options.body !== undefined) {
      if (operation.consumes?.includes('multipart/form-data')) {
        expect(init?.body).toBeInstanceOf(FormData);
        expect(init?.headers).not.toHaveProperty('Content-Type');
      } else if (!operation.consumes?.includes('application/x-www-form-urlencoded')) {
        expect(JSON.parse(init?.body as string)).toEqual(options.body);
      }
    }
  });

  test('http: documented and adversarial errors preserve status; never retry', async () => {
    const statuses = new Set([400,401,403,404,409,429,500,503, ...Object.keys(operation.responses).filter(c => /^[45]\d\d$/.test(c)).map(Number)]);
    for (const status of statuses) {
      const fetcher = jest.fn<ApiFetch>().mockResolvedValue(response(status, { detail: 'fixture denial' }));
      const client = createApiClient({ baseUrl: 'https://test.invalid', fetch: fetcher });
      await expect(client.request(operation, fixture(operation))).rejects.toMatchObject({ kind: 'http', status, details: { detail: 'fixture denial' } });
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(fetcher.mock.calls[0][1]?.headers).not.toHaveProperty('Authorization');
    }
  });

  test('offline: network failure is stable and is not retried', async () => {
    const fetcher = jest.fn<ApiFetch>().mockRejectedValue(new TypeError('Network request failed'));
    await expect(createApiClient({ baseUrl: 'https://test.invalid', fetch: fetcher }).request(operation, fixture(operation))).rejects.toMatchObject({ kind: 'network' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  test('timeout: abort a stalled request at the deadline', async () => {
    jest.useFakeTimers();
    try {
      const fetcher = jest.fn<ApiFetch>().mockImplementation((_url, init) => new Promise((_resolve, reject) => init!.signal!.addEventListener('abort', () => reject(new Error('aborted')))));
      const pending = createApiClient({ baseUrl: 'https://test.invalid', fetch: fetcher, timeoutMs: 25 }).request(operation, fixture(operation));
      const assertion = expect(pending).rejects.toMatchObject({ kind: 'timeout' });
      jest.advanceTimersByTime(25);
      await assertion;
      expect(fetcher).toHaveBeenCalledTimes(1);
    } finally { jest.useRealTimers(); }
  });

  test('cancel: caller abort is different from a network error', async () => {
    const controller = new AbortController();
    const fetcher = jest.fn<ApiFetch>().mockImplementation((_url, init) => new Promise((_resolve, reject) => init!.signal!.addEventListener('abort', () => reject(new Error('aborted')))));
    const pending = createApiClient({ baseUrl: 'https://test.invalid', fetch: fetcher }).request(operation, { ...fixture(operation), signal: controller.signal });
    const assertion = expect(pending).rejects.toMatchObject({ kind: 'cancelled' });
    controller.abort();
    await assertion;
  });

  if (operation.parameters.some(p => p.required)) test('required: missing required parameters never reach fetch', async () => {
    const fetcher = jest.fn<ApiFetch>();
    const client = createApiClient({ baseUrl: 'https://test.invalid', fetch: fetcher });
    for (const p of operation.parameters.filter(p => p.required)) {
      const options = fixture(operation);
      if (p.in === 'path') delete options.path![p.name];
      else if (p.in === 'query') delete options.query![p.name];
      else if (p.in === 'body') delete options.body;
      else if (p.in === 'formData') delete (options.body as Record<string, unknown>)[p.name];
      else continue;
      await expect(client.request(operation, options)).rejects.toMatchObject({ kind: 'configuration' });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
});
