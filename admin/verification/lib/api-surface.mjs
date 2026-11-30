import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';

const ADMIN_PATH_PREFIX = '/admin/';
const PAGING_PARAMS = new Set(['page', 'page_size']);
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const MAX_FIELD_DEPTH = 3;

function resolveRef(doc, node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 6) return node;
  if (typeof node.$ref !== 'string' || !node.$ref.startsWith('#/')) return node;
  let target = doc;
  for (const raw of node.$ref.slice(2).split('/')) {
    const key = raw.replace(/~1/g, '/').replace(/~0/g, '~');
    target = target?.[key];
  }
  return resolveRef(doc, target, depth + 1);
}

/**
 * Field paths a documented schema promises, e.g. `reports`, `reports[].flags`.
 * `additionalProperties: true` documents no fields, so it is skipped.
 */
function collectFields(doc, schema, prefix, fields, depth = 0) {
  const resolved = resolveRef(doc, schema);
  if (!resolved || typeof resolved !== 'object' || depth > MAX_FIELD_DEPTH) {
    return;
  }
  if (Array.isArray(resolved.allOf)) {
    for (const part of resolved.allOf) {
      collectFields(doc, part, prefix, fields, depth);
    }
  }
  if ((resolved.type === 'array' || resolved.items) && resolved.items) {
    collectFields(
      doc,
      resolved.items,
      prefix ? `${prefix}[]` : prefix,
      fields,
      depth + 1,
    );
    return;
  }
  const properties = resolved.properties;
  if (!properties || typeof properties !== 'object') return;
  for (const [name, child] of Object.entries(properties)) {
    const path = prefix ? `${prefix}.${name}` : name;
    fields.add(path);
    collectFields(doc, resolveRef(doc, child), path, fields, depth + 1);
  }
}

function responseSchema(doc, operation) {
  const responses = operation?.responses ?? {};
  const code = Object.keys(responses)
    .filter((key) => /^2\d\d$/.test(key))
    .sort()[0];
  if (!code) return null;
  const response = resolveRef(doc, responses[code]);
  return resolveRef(doc, response?.content?.['application/json']?.schema ?? null);
}

function queryParams(doc, operation) {
  const params = new Set();
  for (const raw of operation?.parameters ?? []) {
    const param = resolveRef(doc, raw);
    if (!param || param.in !== 'query' || typeof param.name !== 'string') continue;
    // Swagger drops inherited pagination params to `undefined`; compare the rest.
    if (PAGING_PARAMS.has(param.name)) continue;
    params.add(param.name);
  }
  return params;
}

/** The admin routes, query params and documented response fields of an OpenAPI document. */
export function adminSurface(doc) {
  const surface = new Map();
  for (const [routePath, operations] of Object.entries(doc?.paths ?? {})) {
    if (!routePath.startsWith(ADMIN_PATH_PREFIX)) continue;
    for (const method of METHODS) {
      const operation = operations?.[method];
      if (!operation) continue;
      const fields = new Set();
      collectFields(doc, responseSchema(doc, operation), '', fields);
      surface.set(`${method.toUpperCase()} ${routePath}`, {
        params: queryParams(doc, operation),
        fields,
      });
    }
  }
  return surface;
}

/**
 * What `main`'s contract promises that the deployed document does not serve.
 * Extra deployed routes are ignored: the API may legitimately be ahead.
 */
export function diffAdminSurface(contractDoc, deployedDoc) {
  const contract = adminSurface(contractDoc);
  const deployed = adminSurface(deployedDoc);
  const missingRoutes = [];
  const missingParams = [];
  const missingFields = [];
  let contractParams = 0;
  let contractFields = 0;

  for (const [route, spec] of contract) {
    contractParams += spec.params.size;
    contractFields += spec.fields.size;
    const actual = deployed.get(route);
    if (!actual) {
      missingRoutes.push(route);
      continue;
    }
    for (const param of spec.params) {
      if (!actual.params.has(param)) missingParams.push(`${route} ?${param}`);
    }
    for (const field of spec.fields) {
      if (!actual.fields.has(field)) missingFields.push(`${route} ${field}`);
    }
  }

  return {
    missingRoutes,
    missingParams,
    missingFields,
    contractRoutes: contract.size,
    contractParams,
    contractFields,
  };
}

export function surfaceGapCount(diff) {
  return (
    diff.missingRoutes.length +
    diff.missingParams.length +
    diff.missingFields.length
  );
}

export function formatSurfaceDiff(diff) {
  const lines = [];
  if (diff.missingRoutes.length) {
    lines.push(`missing routes: ${diff.missingRoutes.join(' | ')}`);
  }
  if (diff.missingParams.length) {
    lines.push(`missing query params: ${diff.missingParams.join(' | ')}`);
  }
  if (diff.missingFields.length) {
    lines.push(`missing response fields: ${diff.missingFields.join(' | ')}`);
  }
  return lines.join('\n');
}

export function loadContract(filePath) {
  return yaml.load(readFileSync(filePath, 'utf8'));
}

/** `/docs-json` is served at the API origin root, above the `/api/v1` base. */
export function docsUrlForApiBase(apiBaseUrl) {
  const url = new URL(apiBaseUrl);
  const docsPath = url.pathname
    .replace(/\/+$/, '')
    .replace(/\/api\/v\d+$/i, '');
  return new URL(`${docsPath}/docs-json`, url.origin).href;
}

export async function fetchDeployedDocs(apiBaseUrl, { fetchImpl = fetch } = {}) {
  const docsUrl = docsUrlForApiBase(apiBaseUrl);
  const response = await fetchImpl(docsUrl, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(
      `The deployed API ${docsUrl} returned HTTP ${response.status}; cannot read its admin surface.`,
    );
  }
  return response.json();
}

export async function assertAdminSurfaceMatchesContract({
  apiBaseUrl,
  contractPath,
  fetchImpl = fetch,
}) {
  const contract = loadContract(contractPath);
  const deployed = await fetchDeployedDocs(apiBaseUrl, { fetchImpl });
  const diff = diffAdminSurface(contract, deployed);
  if (surfaceGapCount(diff) > 0) {
    throw new Error(
      `The deployed admin surface is behind ${contractPath}.\n${formatSurfaceDiff(diff)}`,
    );
  }
  return `${diff.contractRoutes} admin routes, ${diff.contractParams} query params and ${diff.contractFields} response fields match`;
}
