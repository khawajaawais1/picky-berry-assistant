import type { Page, Route } from '@playwright/test';

/**
 * The team API's account endpoints (`/auth/*`, `/me`), faked in the browser for the built web
 * export (ADR-065).
 *
 * The harness builds the export with `EXPO_PUBLIC_API_BASE_URL` on the reserved `.invalid` TLD
 * (`playwright.config.ts`), so a request that is not faked here can never reach a real server.
 * This answers `/auth/*` the way the served contract does. Register remembers the nickname so a
 * later login answers with it, as a real account would. Anything else is a 404, so a journey
 * that starts reading another endpoint fails visibly until it is faked here too.
 *
 * The export calls the API cross-origin, so every answer carries CORS headers and a preflight
 * is answered before the request it guards.
 */
export const FAKE_API_ORIGIN = 'https://picky-api.invalid';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
};

/**
 * The picker's rolling analytics (`GET /me/analytics`), with the window's last day fixed so a
 * chart does not move with the machine's clock. The values are deliberately long in the places
 * the 200 % fix was about: “10 h 20 min” and “2 h 5 min” are the figures that used to break
 * inside a half-width column.
 */
const ANALYTICS_WINDOW = {
  days: 30,
  from: '2026-10-31',
  to: '2026-11-29',
  timezone: 'Europe/Helsinki',
};

const ANALYTICS_DATES = Array.from({ length: ANALYTICS_WINDOW.days }, (_, index) =>
  new Date(Date.UTC(2026, 9, 31) + index * 86_400_000).toISOString().slice(0, 10),
);

const MY_ANALYTICS = {
  window: ANALYTICS_WINDOW,
  visits: { count: 18, total_stay_min: 620, median_stay_min: 125, longest_stay_min: 240 },
  zones_visited: {
    count: 12,
    top: [
      {
        zone_id: 'cc0e7929-de9f-516a-9049-7a25a1a6d092',
        zone_name: 'Laajavuori 1',
        visits: 6,
        median_stay_min: 125,
        last_visit_at: '2026-11-27T10:00:00.000Z',
      },
    ],
  },
  reports: {
    count: 7,
    by_species: [
      { species: 'bilberry', count: 4, avg_rating: 3.6 },
      { species: 'lingonberry', count: 3, avg_rating: 4.2 },
    ],
  },
  daily: ANALYTICS_DATES.map((date, index) => ({
    date,
    visits: (index * 7) % 6,
    stay_min: (index * 7) % 6 === 0 ? 0 : 30 + ((index * 13) % 60),
    reports: index % 5 === 0 ? 1 : 0,
  })),
};

/**
 * A zone's privacy-suppressed analytics (`GET /analytics/zones/:id`). Three days are withheld
 * (`null`), so the chart's masked columns are drawn and measured here too — a hidden day is not
 * a zero, and the card says so. The figures match the card's three-over-two rows.
 */
function zoneAnalytics(zoneId: string) {
  return {
    zone_id: zoneId,
    zone_name: 'Laajavuori 1',
    window: ANALYTICS_WINDOW,
    as_of: '2026-11-29T12:00:00.000Z',
    min_users: 5,
    visits: { suppressed: false, count: 12, visitors: 5, median_stay_min: 48 },
    reports: {
      suppressed: false,
      count: 7,
      reporters: 4,
      avg_rating: 3.6,
      by_species: [{ species: 'lingonberry', reports: 4, avg_rating: 3.8 }],
    },
    daily: ANALYTICS_DATES.map((date, index) =>
      index % 10 === 3
        ? { date, visits: null, reports: null }
        : { date, visits: (index * 3) % 5, reports: index % 6 === 0 ? 1 : 0 },
    ),
  };
}

export async function fakeAccountService(page: Page): Promise<void> {
  const nicknames = new Map<string, string | null>();
  const emailByToken = new Map<string, string>();
  const usedResetTokens = new Set<string>();
  let issued = 0;

  function session(email: string) {
    issued += 1;
    emailByToken.set(`access-${issued}`, email);
    return {
      access_token: `access-${issued}`,
      refresh_token: `refresh-${issued}`,
      token_type: 'Bearer',
      expires_in: 900,
      user: {
        id: `00000000-0000-4000-8000-${String(issued).padStart(12, '0')}`,
        email,
        nickname: nicknames.get(email) ?? null,
        role: 'picker',
      },
    };
  }

  function profile(email: string) {
    return {
      id: '00000000-0000-4000-8000-000000000001',
      email,
      // The harness's accounts are verified: the journeys read the verified line.
      email_verified: true,
      nickname: nicknames.get(email) ?? null,
      role: 'picker',
      privacy_level: 'private',
      background_location: false,
      alert_radius_km: 10,
      species_interest: [],
      lang: 'en',
      created_at: '2026-11-21T12:00:00.000Z',
    };
  }

  async function answer(route: Route, status: number, body?: unknown) {
    await route.fulfill({
      status,
      headers: { ...CORS, 'Content-Type': 'application/json' },
      body: body === undefined ? '' : JSON.stringify(body),
    });
  }

  // The marketplace the harness's signed-in picker can browse, talk in and order from.
  const listing = {
    id: '00000000-0000-4000-8000-0000000000a1',
    title: 'Fresh bilberries',
    description: null,
    species: 'bilberry',
    price_cents: 800,
    available_kg: 20,
    place: { area: 'Laajavuori', town: 'Jyväskylä', distance_km: null },
    seller: { id: 'seller', name: 'Matti L.', rating: null, reviews: 0, verified: true },
    harvested_on: '2026-08-28',
    pickup: { place: 'Laajavuori car park', window: '17:00–19:00' },
    status: 'active',
    created_at: '2026-08-28T08:00:00.000Z',
  };
  const lingonberries = {
    ...listing,
    id: '00000000-0000-4000-8000-0000000000a2',
    title: 'Wild lingonberries',
    species: 'lingonberry',
    place: { area: 'Palokka', town: 'Jyväskylä', distance_km: null },
  };
  const messages: Record<string, unknown>[] = [];
  let order: Record<string, unknown> | null = null;
  const thread = () => ({
    listing_id: listing.id,
    buyer_id: 'buyer',
    seller_name: 'Matti L.',
    messages,
  });

  await page.route(`${FAKE_API_ORIGIN}/**`, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: CORS });
      return;
    }

    const path = new URL(request.url()).pathname;
    const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email : '';

    const signedIn = emailByToken.has(
      (request.headers()['authorization'] ?? '').replace(/^Bearer /, ''),
    );
    if (path.startsWith('/api/v1/market/') && !signedIn) {
      await answer(route, 401, { error: { code: 'UNAUTHORIZED', message: 'x' }, request_id: 'm' });
      return;
    }

    switch (path) {
      case '/api/v1/market/listings':
        await answer(route, 200, { listings: [listing, lingonberries] });
        return;
      case `/api/v1/market/listings/${listing.id}`:
        await answer(route, 200, listing);
        return;
      case `/api/v1/market/listings/${listing.id}/messages`:
        if (request.method() === 'POST') {
          messages.push({
            id: `m${messages.length + 1}`,
            author: 'buyer',
            mine: true,
            body: String(body.body ?? ''),
            read: false,
            sent_at: '2026-08-28T14:02:00.000Z',
          });
          await answer(route, 201, thread());
          return;
        }
        await answer(route, 200, thread());
        return;
      case '/api/v1/market/orders': {
        const kilograms = Number(body.kilograms);
        order = {
          id: '00000000-0000-4000-8000-0000000000b1',
          role: 'buyer',
          listing,
          kilograms,
          price_cents: 800,
          subtotal_cents: Math.round(kilograms * 800),
          delivery_cents: 0,
          total_cents: Math.round(kilograms * 800),
          pickup_time: String(body.pickup_time ?? ''),
          status: 'pending',
          created_at: '2026-08-28T15:00:00.000Z',
        };
        await answer(route, 201, order);
        return;
      }

      case '/api/v1/me/analytics':
        // `/visits` reads the picker's rolling window; the cards only draw with this answer.
        await answer(route, 200, MY_ANALYTICS);
        return;
      case '/api/v1/auth/register': {
        // The service's own rule: a registration without both consent versions is refused.
        const consents = (body.consents ?? {}) as Record<string, unknown>;
        if (
          typeof consents.terms_version !== 'string' ||
          typeof consents.privacy_policy_version !== 'string'
        ) {
          await answer(route, 422, {
            error: { code: 'CONSENT_REQUIRED', message: 'x' },
            request_id: 'c',
          });
          return;
        }
        nicknames.set(email, typeof body.nickname === 'string' ? body.nickname : null);
        await answer(route, 201, session(email));
        return;
      }
      case '/api/v1/auth/login':
        await answer(route, 200, session(email));
        return;
      case '/api/v1/auth/refresh':
        await answer(route, 200, session(''));
        return;
      case '/api/v1/auth/logout':
        await answer(route, 204);
        return;
      case '/api/v1/auth/password-reset':
        // The service's own answer for every address: accepted, whether or not one is registered.
        await answer(route, 202);
        return;
      case '/api/v1/auth/password-reset/confirm': {
        const token = typeof body.token === 'string' ? body.token : '';
        const password = typeof body.password === 'string' ? body.password : '';
        const validPassword = password.length >= 10 && /\d/.test(password);
        if (token === 'harness-reset-token' && validPassword && !usedResetTokens.has(token)) {
          usedResetTokens.add(token);
          await answer(route, 204);
          return;
        }
        await answer(route, 422, {
          error: { code: 'INVALID_RESET_TOKEN', message: 'x' },
          request_id: 'reset',
        });
        return;
      }
      case '/api/v1/me': {
        const token = (request.headers()['authorization'] ?? '').replace(/^Bearer /, '');
        const owner = emailByToken.get(token);
        if (owner === undefined) {
          await answer(route, 401, {
            error: { code: 'UNAUTHORIZED', message: 'x' },
            request_id: 'h',
          });
          return;
        }
        if (request.method() === 'DELETE') {
          await answer(route, 204);
          return;
        }
        await answer(route, 200, profile(owner));
        return;
      }
      case '/api/v1/me/export': {
        const token = (request.headers()['authorization'] ?? '').replace(/^Bearer /, '');
        const owner = emailByToken.get(token) ?? '';
        await answer(route, 200, {
          profile: profile(owner),
          consents: [],
          devices: [],
          visits: [],
          reports: [],
        });
        return;
      }
      default:
        if (path.startsWith('/api/v1/analytics/zones/')) {
          // `/zone-reports` asks for the zone's trends; the id is the path's own last segment.
          await answer(
            route,
            200,
            zoneAnalytics(decodeURIComponent(path.slice('/api/v1/analytics/zones/'.length))),
          );
          return;
        }
        if (order !== null && path === `/api/v1/market/orders/${String(order.id)}`) {
          await answer(route, 200, order);
          return;
        }
        await answer(route, 404, {
          error: { code: 'NOT_FOUND', message: 'not faked by the harness' },
          request_id: 'harness',
        });
    }
  });
}
