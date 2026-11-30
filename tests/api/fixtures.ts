import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ApiOperation, ApiParameter, RequestOptions } from '@/lib/api/client';

type Parameter = ApiParameter & { type?: string; enum?: unknown[]; schema?: Record<string, unknown> };
type Operation = ApiOperation & {
  key: string;
  operationId: string;
  parameters: Parameter[];
  responses: Record<string, unknown>;
};
type PathItem = Record<string, unknown> & { parameters?: Parameter[] };
export const schema = JSON.parse(readFileSync(resolve('docs/api/schema.swagger.json'), 'utf8')) as {
  paths: Record<string, PathItem>;
  definitions: Record<string, unknown>;
  consumes: string[];
};

// Read the original operation metadata, including shared path parameters.
export const operations: Operation[] = Object.entries(schema.paths).flatMap(([path, item]) =>
  Object.entries(item).filter(([method]) => ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'].includes(method)).map(([method, data]) => {
    const operation = data as { operationId: string; parameters?: Parameter[]; responses: Record<string, unknown>; consumes?: string[] };
    const params = new Map([...item.parameters ?? [], ...operation.parameters ?? []].map(p => [`${p.in}:${p.name}`, p]));
    return { ...operation, path, method: method.toUpperCase(), key: `${method.toUpperCase()} ${path}`, parameters: [...params.values()], consumes: operation.consumes ?? schema.consumes };
  }),
);

export function fixture(operation: Operation): RequestOptions {
  const options: RequestOptions = { path: {}, query: {} };
  for (const p of operation.parameters) {
    if (p.in === 'path') options.path![p.name] = p.name === 'format' ? '.json' : 'test-ID';
    if (p.in === 'query') options.query![p.name] = p.type === 'integer' || p.type === 'number' ? 0 : p.type === 'boolean' ? false : 'ঢাকা & + / ? #';
    if (p.in === 'body') options.body = { fixture: true };
    if (p.in === 'formData') {
      options.body ??= {};
      (options.body as Record<string, unknown>)[p.name] = p.type === 'file' ? { uri: 'file:///test-only.txt', name: 'test-only.txt', type: 'text/plain' } : 'fixture';
    }
  }
  return options;
}

export function response(status = 200, body: unknown = { fixture: true }, contentType = 'application/json'): Response {
  return {
    status, ok: status >= 200 && status < 300,
    headers: { get: () => contentType },
    text: async () => typeof body === 'string' ? body : JSON.stringify(body),
    blob: async () => body,
  } as unknown as Response;
}
