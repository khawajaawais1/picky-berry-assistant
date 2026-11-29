import { render, screen, within } from '@testing-library/react-native';

import type { ZoneAnalytics } from '@/services/analytics';

import { ZoneTrendsCard } from '../zone-trends-card';

const ZONE: ZoneAnalytics = {
  zoneId: 'z1',
  zoneName: 'Laajavuori 21',
  window: { days: 30, from: '2026-10-31', to: '2026-11-29', timezone: 'Europe/Helsinki' },
  asOf: '2026-11-29T03:00:00.000Z',
  minUsers: 3,
  visits: { suppressed: false, count: 12, visitors: 5, medianStayMin: 48 },
  reports: {
    suppressed: false,
    count: 7,
    reporters: 4,
    avgRating: 3.6,
    bySpecies: [
      { species: 'bilberry', count: 6, avgRating: 3.8 },
      { species: 'lingonberry', count: 1, avgRating: null },
    ],
  },
  daily: [],
};

describe('ZoneTrendsCard', () => {
  it('prints the zone’s visits and reports for the window', async () => {
    await render(<ZoneTrendsCard analytics={ZONE} />);

    const card = within(screen.getByTestId('zone-trends'));
    expect(card.getByText('Last 30 days in this zone')).toBeOnTheScreen();
    expect(card.getByTestId('zone-trends-visits')).toHaveTextContent('12');
    expect(card.getByTestId('zone-trends-visitors')).toHaveTextContent('5');
    expect(card.getByTestId('zone-trends-median')).toHaveTextContent('48 min');
    expect(card.getByTestId('zone-trends-reports')).toHaveTextContent('7');
    expect(card.getByTestId('zone-trends-rating')).toHaveTextContent('3.6 / 5');
    expect(card.getByText('Bilberry · 6 reports · 3.8 / 5')).toBeOnTheScreen();
    expect(card.getByText('Lingonberry · 1 report · –')).toBeOnTheScreen();
  });

  it('hides suppressed figures and says why, never printing a zero for them', async () => {
    await render(
      <ZoneTrendsCard
        analytics={{ ...ZONE, visits: { suppressed: true }, reports: { suppressed: true } }}
      />,
    );

    expect(screen.getByTestId('zone-trends-visits-hidden')).toHaveTextContent(
      'Visits are hidden until at least 3 pickers have been here, to keep them anonymous.',
    );
    expect(screen.getByTestId('zone-trends-reports-hidden')).toHaveTextContent(
      'Reports are hidden until at least 3 pickers have reported here, to keep them anonymous.',
    );
    expect(screen.queryByTestId('zone-trends-visits')).toBeNull();
    expect(screen.queryByTestId('zone-trends-reports')).toBeNull();
  });
});
