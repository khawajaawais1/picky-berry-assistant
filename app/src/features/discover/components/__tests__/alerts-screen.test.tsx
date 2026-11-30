import { fireEvent, render, screen } from '@testing-library/react-native';

import { QueryProvider } from '@/services/query-client';

import { REASONING_ALERTS } from '../../test-fixtures';
import { AlertsScreen } from '../alerts-screen';

function renderAlerts(props: Partial<Parameters<typeof AlertsScreen>[0]> = {}) {
  return render(<AlertsScreen alertsSource={{ list: async () => REASONING_ALERTS }} {...props} />, {
    wrapper: QueryProvider,
  });
}

describe('AlertsScreen', () => {
  it('draws each served alert: where, how good, how sure, and the rule’s own sentence', async () => {
    await renderAlerts();

    expect(await screen.findByText('Bilberry in Laajavuori 22')).toBeOnTheScreen();
    expect(screen.getByText('CORE PICKER · FORECAST REASONING')).toBeOnTheScreen();
    expect(screen.getByText('Alerts from the forest')).toBeOnTheScreen();
    expect(screen.getByText('71 / 100 yield')).toBeOnTheScreen();
    expect(screen.getByText('High confidence')).toBeOnTheScreen();
    expect(
      screen.getByText('Ripe bilberry in zone Laajavuori 22 — yield score 71, high confidence.'),
    ).toBeOnTheScreen();
  });

  it('draws the twenty best alerts only, best first', async () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      ...REASONING_ALERTS[0]!,
      zoneId: `zone-${i}`,
      zoneName: `Zone ${i}`,
      score: i,
    }));

    await renderAlerts({ alertsSource: { list: async () => many } });

    expect(await screen.findByText('Bilberry in Zone 29')).toBeOnTheScreen();
    expect(screen.getByText('Bilberry in Zone 10')).toBeOnTheScreen();
    expect(screen.queryByText('Bilberry in Zone 9')).not.toBeOnTheScreen();
  });

  it('leaves out alerts for zones this phone cannot open, and counts the twenty from what is left', async () => {
    // The service scores every zone it knows; the phone reads only the pilot area. The best
    // scores can all be outside it, and each of those opened a page that said the zone is unknown.
    const many = Array.from({ length: 30 }, (_, i) => ({
      ...REASONING_ALERTS[0]!,
      zoneId: `zone-${i}`,
      zoneName: `Zone ${i}`,
      score: i,
    }));
    const readable = new Set(many.slice(0, 25).map((alert) => alert.zoneId));

    await renderAlerts({ alertsSource: { list: async () => many }, readableZoneIds: readable });

    expect(await screen.findByText('Bilberry in Zone 24')).toBeOnTheScreen();
    expect(screen.queryByText('Bilberry in Zone 29')).not.toBeOnTheScreen();
    expect(screen.getByText('Bilberry in Zone 5')).toBeOnTheScreen();
    expect(screen.queryByText('Bilberry in Zone 4')).not.toBeOnTheScreen();
  });

  it('says there is nothing to alert about when none of the alerts is for a readable zone', async () => {
    await renderAlerts({ readableZoneIds: new Set(['some-other-zone']) });

    expect(await screen.findByTestId('alerts-empty')).toBeOnTheScreen();
  });

  it('opens the alert’s zone for the berry it is about', async () => {
    const onOpenZone = jest.fn();
    await renderAlerts({ onOpenZone });

    await fireEvent.press(await screen.findByRole('button', { name: 'Open Laajavuori 22' }));

    expect(onOpenZone).toHaveBeenCalledWith('zone-a', 'bilberry');
  });

  it('says when there is nothing to alert about', async () => {
    await renderAlerts({ alertsSource: { list: async () => [] } });

    expect(await screen.findByTestId('alerts-empty')).toBeOnTheScreen();
  });

  it('says the alerts could not be read, rather than drawing none', async () => {
    await renderAlerts({ alertsSource: { list: () => Promise.reject(new Error('offline')) } });

    expect(await screen.findByText('Alerts could not be read.')).toBeOnTheScreen();
  });

  it('lets the picker try again after a failed read, as when the service was asleep', async () => {
    const list = jest
      .fn<Promise<typeof REASONING_ALERTS>, []>()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValue(REASONING_ALERTS);
    await renderAlerts({ alertsSource: { list } });

    fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Bilberry in Laajavuori 22')).toBeOnTheScreen();
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('offers no retry while the alerts are loading or drawn', async () => {
    await renderAlerts();

    expect(await screen.findByText('Bilberry in Laajavuori 22')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeOnTheScreen();
  });
});
