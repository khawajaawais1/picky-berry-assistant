import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  adminSurface,
  assertAdminSurfaceMatchesContract,
  diffAdminSurface,
  docsUrlForApiBase,
  loadContract,
  surfaceGapCount,
} from '../lib/api-surface.mjs';

const ADMIN_DIR = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const CONTRACT_PATH = path.resolve(
  ADMIN_DIR,
  '..',
  'picky-server',
  'docs',
  'openapi',
  'admin.yaml',
);

function contractDoc() {
  return {
    paths: {
      '/admin/reports': {
        get: {
          parameters: [
            { name: 'species', in: 'query' },
            { $ref: '#/components/parameters/Page' },
            { $ref: '#/components/parameters/PageSize' },
            { name: 'report_id', in: 'query' },
          ],
          responses: {
            200: {
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      reports: {
                        type: 'array',
                        items: { $ref: '#/components/schemas/AdminReport' },
                      },
                      total: { type: 'integer' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      '/admin/operations/alerts': {
        get: {
          parameters: [{ name: 'limit', in: 'query' }],
          responses: {
            200: {
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      alerts: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            id: { type: 'integer' },
                            check_id: { type: 'string' },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    components: {
      parameters: {
        Page: { name: 'page', in: 'query' },
        PageSize: { name: 'page_size', in: 'query' },
      },
      schemas: {
        AdminReport: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            flags: { type: 'array', items: { type: 'string' } },
          },
        },
      },
    },
  };
}

function deployedDoc(overrides = {}) {
  const doc = contractDoc();
  return {
    ...doc,
    paths: { ...doc.paths, ...overrides.paths },
  };
}

test('the diff names every missing route, query param and response field', () => {
  const deployed = deployedDoc({
    paths: {
      '/admin/reports': {
        get: {
          parameters: [{ name: 'species', in: 'query' }],
          responses: {
            200: {
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      reports: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: { id: { type: 'string' } },
                        },
                      },
                      total: { type: 'integer' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      '/admin/operations/alerts': undefined,
    },
  });

  const diff = diffAdminSurface(contractDoc(), deployed);

  assert.deepEqual(diff.missingRoutes, ['GET /admin/operations/alerts']);
  assert.deepEqual(diff.missingParams, [
    'GET /admin/reports ?report_id',
  ]);
  assert.deepEqual(diff.missingFields, [
    'GET /admin/reports reports[].flags',
  ]);
  assert.equal(diff.contractRoutes, 2);
  assert.equal(surfaceGapCount(diff), 3);
});

test('paging params and extra deployed routes do not count as drift', () => {
  const deployed = contractDoc();
  deployed.paths['/admin/ml/health'] = {
    get: { responses: { 200: { description: 'ok' } } },
  };
  deployed.paths['/admin/reports'].get.parameters.push(
    { name: 'page', in: 'query' },
    { name: 'page_size', in: 'query' },
  );

  const diff = diffAdminSurface(contractDoc(), deployed);

  assert.equal(surfaceGapCount(diff), 0);
});

test('the check passes when the deployed document matches the committed contract', async () => {
  const realContract = loadContract(CONTRACT_PATH);
  const passing = await assertAdminSurfaceMatchesContract({
    apiBaseUrl: 'https://api.example.com/api/v1',
    contractPath: CONTRACT_PATH,
    fetchImpl: async () => ({ ok: true, json: async () => realContract }),
  });
  assert.match(passing, /admin routes/);
  assert.match(passing, /response fields match/);
});

test('the check fails with the gap list when a route is missing', async () => {
  await assert.rejects(
    () =>
      assertAdminSurfaceMatchesContract({
        apiBaseUrl: 'https://api.example.com/api/v1',
        contractPath: CONTRACT_PATH,
        fetchImpl: async () => ({
          ok: true,
          json: async () => ({ paths: {} }),
        }),
      }),
    (error) => {
      assert.match(error.message, /deployed admin surface is behind/);
      assert.match(error.message, /missing routes:/);
      assert.match(error.message, /GET \/admin\/reports/);
      return true;
    },
  );
});

test('the deployed docs URL sits at the API origin root', () => {
  assert.equal(
    docsUrlForApiBase('https://api.example.com/api/v1'),
    'https://api.example.com/docs-json',
  );
  assert.equal(
    docsUrlForApiBase('https://api.example.com/api/v1/'),
    'https://api.example.com/docs-json',
  );
  assert.equal(
    docsUrlForApiBase('http://127.0.0.1:3100/api/v1'),
    'http://127.0.0.1:3100/docs-json',
  );
});

test("main's committed contract still documents the trust route and target filter", () => {
  const surface = adminSurface(loadContract(CONTRACT_PATH));

  assert.ok(surface.has('PATCH /admin/users/{id}/trust'));
  assert.ok(surface.has('POST /admin/reports/{id}/verdict'));
  assert.ok(surface.has('GET /admin/operations/alerts'));
  assert.ok(surface.get('GET /admin/audit').params.has('target_id'));
  assert.ok(surface.get('GET /admin/reports').params.has('visibility'));
  assert.ok(
    surface.get('GET /admin/reports').fields.has('reports[].admin_hidden'),
  );
});
