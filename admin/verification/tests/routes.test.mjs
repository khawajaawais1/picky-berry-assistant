import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRoutes, ROUTES } from '../lib/routes.mjs';

const fixtures = {
  zone: { id: '11111111-1111-4111-8111-111111111111', name: 'Admin verification forest' },
  user: { id: '22222222-2222-4222-8222-222222222222' },
  reports: {
    visible_id: '33333333-3333-4333-8333-333333333331',
    hidden_id: '33333333-3333-4333-8333-333333333332',
  },
  jobs: {
    failed_dedupe_key: 'admin-verification:failed',
    expired_lease_dedupe_key: 'admin-verification:expired-lease',
  },
  admin_email: 'admin@example.com',
};

test('covers every SPA route exactly once', () => {
  const paths = ROUTES.map((route) => route.path);
  assert.equal(new Set(paths).size, paths.length);
  assert.deepEqual(new Set(paths), new Set([
    '/sign-in',
    '/',
    '/operations',
    '/map',
    '/zones',
    '/zones/:zoneId',
    '/jobs',
    '/moderation',
    '/reports',
    '/users',
    '/users/:userId',
    '/analytics',
    '/lab',
    '/audit',
    '/not-a-route',
  ]));
});

test('resolves dynamic routes from fixture ids and keeps the redirect contract', () => {
  const routes = buildRoutes(fixtures);
  const byId = new Map(routes.map((route) => [route.id, route]));

  assert.equal(byId.get('zone-detail').path, `/zones/${fixtures.zone.id}`);
  assert.equal(byId.get('zone-detail').heading, fixtures.zone.name);
  assert.equal(byId.get('user-detail').path, `/users/${fixtures.user.id}`);
  assert.equal(byId.get('user-detail').heading, fixtures.admin_email);
  assert.equal(byId.get('reports').finalPath, '/moderation');
  assert.equal(byId.get('not-found').heading, null);
});

test('requires an observable heading or marker for every route', () => {
  for (const route of ROUTES) {
    assert.ok(
      route.heading !== null || route.markers.length > 0,
      `${route.id} needs a heading or marker`,
    );
    assert.ok(route.description, `${route.id} needs a description for evidence`);
  }
  for (const route of ROUTES.filter((item) => item.auth === 'admin')) {
    assert.ok(route.markers.length > 0, `${route.id} needs a data marker`);
  }
});

test('refuses to build routes without the fixture ids they need', () => {
  assert.throws(() => buildRoutes({ ...fixtures, zone: {} }), /zone id/i);
  assert.throws(() => buildRoutes({ ...fixtures, user: {} }), /user id/i);
});
