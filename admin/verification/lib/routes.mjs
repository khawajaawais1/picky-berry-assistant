/**
 * Every route in admin/src/App.tsx, plus the /reports redirect and the wildcard route.
 * A route is only considered smoked when its heading or a data marker is visible.
 */
export const ROUTES = [
  {
    id: 'sign-in',
    path: '/sign-in',
    auth: 'public',
    heading: 'The operator side of the berry map.',
    markers: ['Admin access'],
    description: 'signed-out operator sign-in form and API origin',
  },
  {
    id: 'overview',
    path: '/',
    auth: 'admin',
    heading: 'Control room',
    markers: ['Zone coverage'],
    description: 'overview counters and recent activity',
  },
  {
    id: 'operations',
    path: '/operations',
    auth: 'admin',
    heading: 'Operations',
    markers: ['Health checks', 'Recent alert deliveries'],
    description: 'health checks, alert deliveries and running jobs',
  },
  {
    id: 'map',
    path: '/map',
    auth: 'admin',
    heading: 'Map',
    markers: ['Spots'],
    description: 'map spots and score legend',
  },
  {
    id: 'zones',
    path: '/zones',
    auth: 'admin',
    heading: 'Zones',
    markers: ['Best score'],
    description: 'zone search and score table',
  },
  {
    id: 'zone-detail',
    path: '/zones/:zoneId',
    auth: 'admin',
    heading: null,
    markers: ['Current scores', 'Species fit'],
    description: 'zone facts, scores, reports, visits and jobs',
  },
  {
    id: 'jobs',
    path: '/jobs',
    auth: 'admin',
    heading: 'Queue',
    markers: ['Stuck'],
    description: 'queue filters, lease evidence and retry controls',
  },
  {
    id: 'moderation',
    path: '/moderation',
    auth: 'admin',
    heading: 'Moderation triage',
    markers: ['reports to triage'],
    description: 'moderation filters and visibility controls',
  },
  {
    id: 'reports',
    path: '/reports',
    finalPath: '/moderation',
    auth: 'admin',
    heading: 'Moderation triage',
    markers: ['reports to triage'],
    description: 'legacy reports route redirects to moderation',
  },
  {
    id: 'users',
    path: '/users',
    auth: 'admin',
    heading: 'Accounts',
    markers: ['Change role'],
    description: 'account search, roles and activity',
  },
  {
    id: 'user-detail',
    path: '/users/:userId',
    auth: 'admin',
    heading: null,
    markers: ['Account settings', 'Account audit trail'],
    description: 'identity, sessions, reports, visits and audit',
  },
  {
    id: 'analytics',
    path: '/analytics',
    auth: 'admin',
    heading: 'Analytics',
    markers: ['Reports per day'],
    description: 'daily trends, species coverage and score distribution',
  },
  {
    id: 'lab',
    path: '/lab',
    auth: 'admin',
    heading: 'Feature lab',
    markers: ['Request console'],
    description: 'raw request console and quick actions',
  },
  {
    id: 'audit',
    path: '/audit',
    auth: 'admin',
    heading: 'Audit log',
    markers: ['Target'],
    description: 'audit search, filter and evidence drawer',
  },
  {
    id: 'not-found',
    path: '/not-a-route',
    auth: 'admin',
    heading: null,
    markers: ['This route does not exist'],
    title: 'Not found · Picky operator console',
    description: 'wildcard route renders the not-found state',
  },
];

export function buildRoutes(fixtures) {
  const zoneId = fixtures?.zone?.id;
  if (!zoneId) throw new Error('A fixture zone id is required for zone routes.');
  const zoneName = fixtures.zone.name ?? 'Verification zone';
  const userId = fixtures?.user?.id;
  if (!userId) throw new Error('A fixture user id is required for account routes.');
  const userEmail = fixtures.user.email ?? fixtures.admin_email ?? 'verification account';
  const failedKey = fixtures?.jobs?.failed_dedupe_key;
  const expiredKey = fixtures?.jobs?.expired_lease_dedupe_key;
  if (!failedKey || !expiredKey) {
    throw new Error('Fixture job dedupe keys are required for the queue route.');
  }

  return ROUTES.map((route) => {
    if (route.id === 'zone-detail') {
      return {
        ...route,
        path: `/zones/${zoneId}`,
        heading: zoneName,
        markers: [...route.markers, zoneName],
      };
    }
    if (route.id === 'zones') {
      return { ...route, markers: [...route.markers, zoneName] };
    }
    if (route.id === 'user-detail') {
      return {
        ...route,
        path: `/users/${userId}`,
        heading: userEmail,
      };
    }
    if (route.id === 'users') {
      return {
        ...route,
        markers: [...route.markers, fixtures.admin_email].filter(Boolean),
      };
    }
    if (route.id === 'jobs') {
      return {
        ...route,
        markers: [...route.markers, failedKey, expiredKey],
      };
    }
    return { ...route };
  });
}
