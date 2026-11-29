import { render, screen } from '@testing-library/react-native';

import { QueryProvider } from '@/services/query-client';
import type { ZoneAnalytics } from '@/services/analytics';
import type { ZoneReportPage } from '@/services/reports';

import { ZoneReportsScreen } from '../zone-reports-screen';

const PAGE: ZoneReportPage = {
  zoneId: 'zone-a',
  zoneName: 'Laajavuori 21',
  countThisWeek: 2,
  reports: [
    {
      id: 'r1',
      species: 'bilberry',
      rating: 4,
      amount: { value: 1.3, unit: 'L' },
      minutes: 52,
      trust: 'trusted',
      recordedAt: '2026-08-28T10:55:00.000Z',
    },
    {
      id: 'r2',
      species: 'lingonberry',
      rating: 2,
      amount: null,
      minutes: null,
      trust: 'unverified',
      recordedAt: '2026-08-27T09:00:00.000Z',
    },
  ],
};

const TRENDS: ZoneAnalytics = {
  zoneId: 'zone-a',
  zoneName: 'Laajavuori 21',
  window: { days: 30, from: '2026-10-31', to: '2026-11-29', timezone: 'Europe/Helsinki' },
  asOf: '2026-11-29T03:00:00.000Z',
  minUsers: 3,
  visits: { suppressed: false, count: 12, visitors: 5, medianStayMin: 48 },
  reports: { suppressed: true },
  daily: [],
};

describe('ZoneReportsScreen', () => {
  it('shows the zone’s 30-day trends above its reports', async () => {
    const forZone = jest.fn().mockResolvedValue(TRENDS);

    await render(
      <ZoneReportsScreen
        analyticsApi={{ forZone }}
        reportsApi={{ forZone: async () => PAGE }}
        zoneId="zone-a"
      />,
      { wrapper: QueryProvider },
    );

    expect(await screen.findByTestId('zone-trends')).toBeOnTheScreen();
    expect(forZone).toHaveBeenCalledWith('zone-a', { days: 30 });
    expect(screen.getByTestId('zone-trends-visits')).toHaveTextContent('12');
    expect(screen.getByTestId('zone-trends-reports-hidden')).toBeOnTheScreen();
    expect(await screen.findByText('Laajavuori 21 · reports')).toBeOnTheScreen();
  });

  it('keeps the report list when the trends cannot be read, and draws no card', async () => {
    await render(
      <ZoneReportsScreen
        analyticsApi={{ forZone: jest.fn().mockRejectedValue(new Error('offline')) }}
        reportsApi={{ forZone: async () => PAGE }}
        zoneId="zone-a"
      />,
      { wrapper: QueryProvider },
    );

    expect(await screen.findByText('Laajavuori 21 · reports')).toBeOnTheScreen();
    expect(await screen.findByTestId('zone-trends-read-failed')).toBeOnTheScreen();
    expect(screen.queryByTestId('zone-trends')).toBeNull();
  });

  it('lists the zone’s reports from the API, without naming who sent them', async () => {
    const forZone = jest.fn().mockResolvedValue(PAGE);

    await render(
      <ZoneReportsScreen reportsApi={{ forZone }} species="bilberry" zoneId="zone-a" />,
      { wrapper: QueryProvider },
    );

    expect(await screen.findByText('Laajavuori 21 · reports')).toBeOnTheScreen();
    expect(forZone).toHaveBeenCalledWith('zone-a', 'bilberry');
    expect(screen.getByTestId('zone-reports-count')).toHaveTextContent(
      '2 reports in the last 7 days',
    );
    expect(screen.getByText('28 Aug · Rating 4 / 5 · 1.3 L')).toBeOnTheScreen();
    expect(screen.getByText('Trusted')).toBeOnTheScreen();
    expect(screen.getByText('27 Aug · Rating 2 / 5')).toBeOnTheScreen();
    expect(screen.getByText('Unverified')).toBeOnTheScreen();
  });

  it('says when no one has reported the zone yet', async () => {
    await render(
      <ZoneReportsScreen
        reportsApi={{ forZone: async () => ({ ...PAGE, countThisWeek: 0, reports: [] }) }}
        zoneId="zone-a"
      />,
      { wrapper: QueryProvider },
    );

    expect(await screen.findByTestId('zone-reports-empty')).toHaveTextContent(
      'No one has reported this zone yet.',
    );
  });

  it('says the reports could not be read, rather than an empty list', async () => {
    await render(
      <ZoneReportsScreen
        reportsApi={{ forZone: () => Promise.reject(new Error('offline')) }}
        zoneId="zone-a"
      />,
      { wrapper: QueryProvider },
    );

    expect(await screen.findByTestId('zone-reports-read-failed')).toBeOnTheScreen();
  });

  it('names no zone it was not given', async () => {
    await render(<ZoneReportsScreen reportsApi={{ forZone: jest.fn() }} />, {
      wrapper: QueryProvider,
    });

    expect(screen.getByText('Zone reports')).toBeOnTheScreen();
    expect(screen.getByTestId('zone-reports-unknown')).toBeOnTheScreen();
  });
});
