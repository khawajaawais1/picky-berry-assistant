import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { assertBrowserSignIn } from '../lib/browser.mjs';

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('Test server did not expose a numeric port.'));
        return;
      }
      resolve(address.port);
    });
  });
}

function close(server) {
  return new Promise((resolve) => server.close(() => resolve()));
}

const signInPage = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><title>Picky · Operator console</title></head>
  <body>
    <main>
      <h1>Sign in</h1>
      <form>
        <label for="email">Email</label>
        <input id="email" type="email" autocomplete="email">
        <label for="password">Password</label>
        <input id="password" type="password" autocomplete="current-password">
        <button type="submit">Sign in</button>
      </form>
    </main>
  </body>
</html>`;

test(
  'protected admin sends the bypass only to the admin origin',
  { timeout: 30_000 },
  async (t) => {
    const bypassSecret = 'test-protected-admin-secret';
    const adminRequests = [];
    const apiRequests = [];

    const admin = http.createServer((request, response) => {
      adminRequests.push({ method: request.method, headers: request.headers });
      if (request.url !== '/sign-in') {
        response.writeHead(404).end();
        return;
      }
      if (request.headers['x-vercel-protection-bypass'] !== bypassSecret) {
        response.writeHead(403, { 'content-type': 'text/plain' }).end('Protected admin');
        return;
      }
      response
        .writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        .end(signInPage);
    });
    const adminPort = await listen(admin);
    const adminOrigin = `http://127.0.0.1:${adminPort}`;

    const api = http.createServer((request, response) => {
      const requestedHeaders = String(request.headers['access-control-request-headers'] ?? '');
      if (request.method === 'OPTIONS') {
        // A bypass header on the API request would force this preflight, and
        // leaking the secret is deliberately not accepted by the test API.
        if (requestedHeaders.toLowerCase().includes('x-vercel-protection-bypass')) {
          response.writeHead(403).end();
          return;
        }
        response
          .writeHead(204, {
            'access-control-allow-origin': adminOrigin,
            'access-control-allow-methods': 'GET, OPTIONS',
            'access-control-allow-headers': 'accept',
          })
          .end();
        return;
      }
      if (request.url !== '/health') {
        response.writeHead(404).end();
        return;
      }
      apiRequests.push({ method: request.method, headers: request.headers });
      response
        .writeHead(200, {
          'access-control-allow-origin': adminOrigin,
          'content-type': 'application/json',
        })
        .end('{"status":"ok","db":"ok"}');
    });
    const apiPort = await listen(api);

    t.after(async () => {
      await Promise.all([close(api), close(admin)]);
    });

    const result = await assertBrowserSignIn({
      adminUrl: adminOrigin,
      apiHealthUrl: `http://127.0.0.1:${apiPort}/health`,
      bypassSecret,
    });

    assert.match(result, /sign-in form rendered/);
    assert.equal(
      adminRequests.some(({ headers }) => headers['x-vercel-protection-bypass'] === bypassSecret),
      true,
      'the protected admin page must receive the bypass header',
    );
    assert.equal(apiRequests.length, 1, 'the API health request should succeed exactly once');
    assert.equal(
      apiRequests[0].headers['x-vercel-protection-bypass'],
      undefined,
      'the API request must never receive the admin bypass secret',
    );
    assert.equal(
      apiRequests[0].headers['x-vercel-set-bypass-cookie'],
      undefined,
      'the API request must not receive the bypass-cookie directive',
    );
  },
);
