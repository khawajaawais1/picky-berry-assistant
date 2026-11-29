import { render, screen, within } from '@testing-library/react-native';

import type { MyAnalytics } from '@/services/analytics';

import { MyAnalyticsCard } from '../my-analytics-card';

const ANALYTICS: MyAnalytics = {
  window: { days: 30, from: '2026-10-31', to: '2026-11-29', timezone: 'Europe/Helsinki' },
  visits: { count: 4, totalStayMin: 185, medianStayMin: 42, longestStayMin: 95 },
  zonesVisited: {
    count: 2,
    top: [
      {
        zoneId: 'z1',
        zoneName: 'Laajavuori 21',
        visits: 3,
        medianStayMin: 40,
        lastVisitAt: '2026-11-20T10:00:00.000Z',
      },
      {
        zoneId: 'z2',
        zoneName: null,
        visits: 1,
        medianStayMin: 95,
        lastVisitAt: '2026-11-02T10:00:00.000Z',
      },
    ],
  },
  reports: {
    count: 3,
    bySpecies: [{ species: 'bilberry', count: 3, avgRating: 4.25 }],
  },
  daily: [],
};

describe('MyAnalyticsCard', () => {
  it('prints the window’s visits, time, reports and top zones', async () => {
    await render(<MyAnalyticsCard analytics={ANALYTICS} />);

    const card = within(screen.getByTestId('my-analytics'));
    expect(card.getByText('Last 30 days')).toBeOnTheScreen();
    expect(card.getByTestId('my-analytics-visits')).toHaveTextContent('4');
    expect(card.getByTestId('my-analytics-stay')).toHaveTextContent('3 h 5 min');
    expect(card.getByTestId('my-analytics-median')).toHaveTextContent('42 min');
    expect(card.getByTestId('my-analytics-reports')).toHaveTextContent('3');
    expect(card.getByText('Laajavuori 21 · 3 visits')).toBeOnTheScreen();
    // A zone the service no longer names is still counted, under a word, never a blank.
    expect(card.getByText('A zone no longer listed · 1 visit')).toBeOnTheScreen();
    expect(card.getByText('Bilberry · 3 reports · 4.3 / 5')).toBeOnTheScreen();
  });

  it('draws the window day by day', async () => {
    await render(
      <MyAnalyticsCard
        analytics={{
          ...ANALYTICS,
          daily: [
            { date: '2026-11-01', visits: 2, stayMin: 30, reports: 1 },
            { date: '2026-11-02', visits: 0, stayMin: 0, reports: 0 },
          ],
        }}
      />,
    );

    const card = within(screen.getByTestId('my-analytics'));
    expect(card.getAllByTestId(/^daily-bar-/)).toHaveLength(2);
    expect(card.getByLabelText('1 Nov: 2 visits')).toBeOnTheScreen();
  });

  it('says so when the window holds no visits', async () => {
    await render(
      <MyAnalyticsCard
        analytics={{
          ...ANALYTICS,
          visits: { count: 0, totalStayMin: 0, medianStayMin: null, longestStayMin: null },
          zonesVisited: { count: 0, top: [] },
          reports: { count: 0, bySpecies: [] },
        }}
      />,
    );

    expect(screen.getByTestId('my-analytics-empty')).toHaveTextContent(
      'No visits in the last 30 days.',
    );
  });
});
