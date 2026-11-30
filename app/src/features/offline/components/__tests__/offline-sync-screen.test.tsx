import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useNetworkState } from 'expo-network';
import type { ReactNode } from 'react';

import type { BasemapStyle, OfflineBasemap, OfflineBasemapState } from '@/services/basemap';
import { enqueuePhoto } from '@/services/photo-queue/photo-queue';
import { enqueueReport } from '@/services/report-queue';
import { flushReportQueue, type SendOutcome } from '@/services/reports';
import { createSyncCoordinator } from '@/services/sync';
import { addToVisitOutbox } from '@/services/visit-outbox';

import { OfflineSyncScreen } from '../offline-sync-screen';

/**
 * Frame 13 (node `5:23530`) as the app can be true about it today: the header, the status message
 * the device's own network report makes sayable, and the card that says which reports are still
 * waiting on this phone.
 *
 * The frame also draws a downloaded region with its tiles, forecast, storage meter, two actions and
 * a last-sync line, and none of that exists in this app: there is no tile cache and no forecast
 * download (ADR-031). Since ADR-042 the screen draws those parts **as the design's own sample and
 * says so on itself**, so the test asserts the pair rather than an absence: the figures are on the
 * screen, the sentence naming them as the design's sample is above them, and the two actions still
 * claim no role — a control that cannot act must not claim one (AGENTS.md §11.2).
 */
jest.mock('expo-network', () => ({ useNetworkState: jest.fn() }));

const networkState = useNetworkState as jest.MockedFunction<typeof useNetworkState>;

const REPORT = {
  amountText: '1.3 kg',
  minutes: 52,
  recordedAt: '2026-08-28T10:55:00.000Z',
  speciesId: 'lingonberry',
  yieldRating: 4,
  zoneId: 'zone-14',
  zoneName: 'Laajavuori 14',
} as const;

beforeEach(async () => {
  await AsyncStorage.clear();
  // The platform's answer by default: it has not answered, which is the state a screen must not
  // turn into a claim either way.
  networkState.mockReturnValue({});
});

/** A cache with no timers: this file mocks `expo-network`, which `QueryProvider` listens to. */
function CacheProvider({ children }: { children: ReactNode }) {
  const [client] = [new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })];
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const VISIT = {
  clientId: '4cd7a7d4-e6da-4d4c-bdbf-000000000001',
  zoneId: 'zone-14',
  startedAt: '2026-08-28T10:00:00.000Z',
  endedAt: '2026-08-28T10:52:00.000Z',
};

function photo(id: string) {
  return {
    photoId: `4cd7a7d4-e6da-4d4c-bdbf-00000000001${id}`,
    submissionId: '4cd7a7d4-e6da-4d4c-bdbf-000000000020',
    uri: `file:///cache/photo-${id}.jpg`,
    name: 'photo.jpg',
    type: 'image/jpeg',
    queuedAt: '2026-08-28T10:55:00.000Z',
  };
}

/** A coordinator wired as the app wires it, with the reports queue sent through `send`. */
function syncSending(send: jest.Mock<Promise<SendOutcome>>) {
  const sync = createSyncCoordinator();
  sync.register('reports', () => flushReportQueue({ send }));
  return sync;
}

describe('OfflineSyncScreen', () => {
  it('renders the frame’s header', async () => {
    await render(<OfflineSyncScreen />, { wrapper: CacheProvider });

    expect(screen.getByText('ACCOUNT / OFFLINE · SYNC CENTRE')).toBeOnTheScreen();
    expect(screen.getByText('Ready beyond the signal')).toBeOnTheScreen();
  });

  it('says nothing is waiting when the phone is holding no reports', async () => {
    await render(<OfflineSyncScreen />, { wrapper: CacheProvider });

    expect(await screen.findByText('Nothing is waiting to sync.')).toBeOnTheScreen();
  });

  it('lists the reports the phone is holding, as the frame’s card prints them', async () => {
    await enqueueReport(REPORT);

    await render(<OfflineSyncScreen />, { wrapper: CacheProvider });

    expect(await screen.findByText('Waiting to sync · 1 report')).toBeOnTheScreen();
    expect(screen.getByText('Laajavuori 14 · Lingonberry')).toBeOnTheScreen();
    expect(screen.getByText('28 Aug · 52 min · Rating 4 / 5 · 1.3 kg')).toBeOnTheScreen();
    expect(screen.getByText('Queued · report')).toBeOnTheScreen();

    expect(screen.queryByText('Nothing is waiting to sync.')).not.toBeOnTheScreen();
  });

  it('counts several reports in the frame’s own heading', async () => {
    await enqueueReport(REPORT);
    await enqueueReport({
      ...REPORT,
      recordedAt: '2026-08-30T11:00:00.000Z',
      zoneId: 'zone-17',
      zoneName: 'Laajavuori 17',
    });

    await render(<OfflineSyncScreen />, { wrapper: CacheProvider });

    expect(await screen.findByText('Waiting to sync · 2 reports')).toBeOnTheScreen();
    expect(screen.getByText('Laajavuori 17 · Lingonberry')).toBeOnTheScreen();
  });

  it('leaves the harvest off a row that has none, rather than inventing a weight', async () => {
    await enqueueReport({ ...REPORT, amountText: '' });

    await render(<OfflineSyncScreen />, { wrapper: CacheProvider });

    expect(await screen.findByText('28 Aug · 52 min · Rating 4 / 5')).toBeOnTheScreen();
  });

  it('says the reports are on the phone and will be sent when online', async () => {
    await enqueueReport(REPORT);

    await render(<OfflineSyncScreen />, { wrapper: CacheProvider });

    expect(
      await screen.findByText(
        'Saved on this phone. They are sent to the zone service as soon as you are online.',
      ),
    ).toBeOnTheScreen();
  });

  it('says so when the queue cannot be read, rather than calling it empty', async () => {
    jest
      .spyOn(AsyncStorage, 'getItem')
      .mockRejectedValueOnce(new Error('device storage is unreadable'));

    await render(<OfflineSyncScreen />, { wrapper: CacheProvider });

    expect(await screen.findByText('Your saved visits could not be read.')).toBeOnTheScreen();
    // An unreadable queue is not an empty one: the false-empty sentence must not sit above the
    // failure (frontend review, 2026-10-25).
    expect(screen.queryByText('Nothing is waiting to sync.')).not.toBeOnTheScreen();

    jest.restoreAllMocks();
  });

  it('draws the frame’s status message when the device reports no connection', async () => {
    networkState.mockReturnValue({ isConnected: false });

    await render(<OfflineSyncScreen />, { wrapper: CacheProvider });

    expect(screen.getByText('You’re offline')).toBeOnTheScreen();
    expect(
      screen.getByText('Keep picking. Visits and reports are saved on your phone.'),
    ).toBeOnTheScreen();
  });

  it('draws no status message when the connection is up', async () => {
    // The frame's sentence is a claim about the device: it is drawn when it is true and never
    // guessed at (AGENTS.md §11.2).
    networkState.mockReturnValue({ isConnected: true });

    await render(<OfflineSyncScreen />, { wrapper: CacheProvider });

    expect(screen.queryByText('You’re offline')).not.toBeOnTheScreen();
  });

  it('draws no status message before the platform has answered', async () => {
    // `beforeEach` leaves the platform silent, which is the state a screen must not speak in.
    await render(<OfflineSyncScreen />, { wrapper: CacheProvider });

    expect(screen.queryByText('You’re offline')).not.toBeOnTheScreen();
  });

  it('treats a link with no internet behind it as offline', async () => {
    networkState.mockReturnValue({ isConnected: true, isInternetReachable: false });

    await render(<OfflineSyncScreen />, { wrapper: CacheProvider });

    expect(screen.getByText('You’re offline')).toBeOnTheScreen();
  });

  it('sends the queue now, and lists what is left', async () => {
    await enqueueReport(REPORT);
    const send = jest.fn().mockResolvedValue('recorded');

    await render(<OfflineSyncScreen sync={syncSending(send)} />, { wrapper: CacheProvider });
    await fireEvent.press(await screen.findByRole('button', { name: 'Send now' }));

    expect(await screen.findByText('Nothing is waiting to sync.')).toBeOnTheScreen();
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ zoneId: 'zone-14' }));
    expect(screen.getByText(/^Everything is sent · Last sync /)).toBeOnTheScreen();
  });

  it('keeps the queue when the service cannot be reached, and says it will go later', async () => {
    await enqueueReport(REPORT);
    const send = jest.fn().mockResolvedValue('retry');

    await render(<OfflineSyncScreen sync={syncSending(send)} />, { wrapper: CacheProvider });
    await fireEvent.press(await screen.findByRole('button', { name: 'Send now' }));

    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Waiting to sync · 1 report')).toBeOnTheScreen();
    expect(
      await screen.findByText(
        'Not everything could be sent yet. It stays on this phone and is sent when you’re online.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText(/^Last tried /)).toBeOnTheScreen();
  });

  it('counts the visits and photos waiting beside the reports, and offers to send them', async () => {
    await addToVisitOutbox(VISIT);
    await enqueuePhoto(photo('1'));
    await enqueuePhoto(photo('2'));

    await render(<OfflineSyncScreen sync={createSyncCoordinator()} />, {
      wrapper: CacheProvider,
    });

    expect(await screen.findByText('1 visit waiting')).toBeOnTheScreen();
    expect(screen.getByText('2 photos waiting for analysis')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Send now' })).toBeOnTheScreen();
    expect(screen.queryByText('Nothing is waiting to sync.')).not.toBeOnTheScreen();
  });

  it('offers no way to send without the app’s sync', async () => {
    await enqueueReport(REPORT);

    await render(<OfflineSyncScreen />, { wrapper: CacheProvider });

    expect(await screen.findByText('Waiting to sync · 1 report')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Send now' })).not.toBeOnTheScreen();
  });

  it('follows a pass that runs while it is open', async () => {
    await enqueueReport(REPORT);
    const sync = syncSending(jest.fn().mockResolvedValue('recorded'));

    await render(<OfflineSyncScreen sync={sync} />, { wrapper: CacheProvider });
    expect(await screen.findByText('Waiting to sync · 1 report')).toBeOnTheScreen();

    // The shell's triggers run it: the connection came back.
    await act(async () => {
      await sync.sync();
    });

    expect(await screen.findByText('Nothing is waiting to sync.')).toBeOnTheScreen();
  });

  it('says so when the last pass could not read a queue, rather than calling it sent', async () => {
    const sync = createSyncCoordinator();
    sync.register('reports', async () => {
      throw new Error('device storage is unreadable');
    });
    await sync.sync();

    await render(<OfflineSyncScreen sync={sync} />, { wrapper: CacheProvider });

    expect(
      await screen.findByText('Some saved items could not be read on this phone. Try again.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/^Everything is sent/)).not.toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Send now' })).toBeOnTheScreen();
  });
});

describe('OfflineSyncScreen, the storage the offline data takes', () => {
  it('says how much room the waiting photos and the zone scores take', async () => {
    const measureStorage = jest.fn(async () => ({
      photosBytes: 3.14 * 1024 * 1024,
      zoneScoresBytes: 84 * 1024,
    }));

    await render(<OfflineSyncScreen measureStorage={measureStorage} />, {
      wrapper: CacheProvider,
    });

    expect(await screen.findByText('Storage on this phone')).toBeOnTheScreen();
    expect(screen.getByText('Photos waiting · 3.1 MB')).toBeOnTheScreen();
    expect(screen.getByText('Zone scores for offline use · 84 KB')).toBeOnTheScreen();
  });

  it('says so when the storage could not be measured, rather than printing zero', async () => {
    const measureStorage = jest.fn(async () => {
      throw new Error('file system unavailable');
    });

    await render(<OfflineSyncScreen measureStorage={measureStorage} />, {
      wrapper: CacheProvider,
    });

    expect(await screen.findByText('The storage used could not be measured.')).toBeOnTheScreen();
    expect(screen.queryByText(/· 0 KB$/)).not.toBeOnTheScreen();
  });

  it('draws no storage card without a way to measure', async () => {
    await render(<OfflineSyncScreen />, { wrapper: CacheProvider });

    await screen.findByText('Nothing is waiting to sync.');
    expect(screen.queryByText('Storage on this phone')).not.toBeOnTheScreen();
  });
});

/**
 * Downloading the pilot area for offline use (ADR-065, the plan's phase 6): the zone service's
 * snapshot is written into the zone cache, so the map opens without a connection for every berry.
 */

describe('OfflineSyncScreen, downloading the pilot area', () => {
  const zone = (id: string) => ({
    id,
    h3: id,
    name: id,
    score: 50,
    confidence: 'medium' as const,
    ripeness: 'ripe' as const,
    scores: {},
    ring: [],
    updatedAt: null,
  });

  const SNAPSHOT = {
    generatedAt: '2026-08-03T05:00:00.000Z',
    incremental: false,
    zones: {
      bilberry: [zone('a'), zone('b')],
      lingonberry: [zone('a')],
      cloudberry: [],
      crowberry: [],
    },
  };

  it('saves the snapshot and says how many zones it holds', async () => {
    const download = jest.fn(async () => SNAPSHOT);

    await render(<OfflineSyncScreen snapshotSource={{ download }} />, { wrapper: CacheProvider });
    await fireEvent.press(await screen.findByTestId('offline-snapshot-download'));

    expect(await screen.findByText('2 zones saved for offline use.')).toBeOnTheScreen();
    expect(download).toHaveBeenCalledWith(undefined);
  });

  it('asks only for what changed on a second download', async () => {
    const download = jest
      .fn()
      .mockResolvedValueOnce(SNAPSHOT)
      .mockResolvedValueOnce({
        ...SNAPSHOT,
        incremental: true,
        zones: { ...SNAPSHOT.zones, bilberry: [zone('b')], lingonberry: [] },
      });

    await render(<OfflineSyncScreen snapshotSource={{ download }} />, { wrapper: CacheProvider });
    await fireEvent.press(await screen.findByTestId('offline-snapshot-download'));
    await screen.findByText('2 zones saved for offline use.');
    await fireEvent.press(screen.getByTestId('offline-snapshot-download'));

    expect(await screen.findByText('Updated: 1 zone changed.')).toBeOnTheScreen();
    expect(download).toHaveBeenLastCalledWith('2026-08-03T05:00:00.000Z');
  });

  it('says nothing new was saved when the service could not answer', async () => {
    await render(
      <OfflineSyncScreen
        snapshotSource={{ download: async () => Promise.reject(new Error('x')) }}
      />,
      { wrapper: CacheProvider },
    );
    await fireEvent.press(await screen.findByTestId('offline-snapshot-download'));

    expect(
      await screen.findByText('The zone service could not answer. Nothing new was saved.'),
    ).toBeOnTheScreen();
  });

  it('offers no download without the zone service', async () => {
    await render(<OfflineSyncScreen />, { wrapper: CacheProvider });

    expect(screen.queryByTestId('offline-snapshot-download')).not.toBeOnTheScreen();
  });
});

/** An offline map the test moves by hand, as the app's own store would move. */
function fakeOfflineMap(initial: OfflineBasemapState) {
  let state = initial;
  const listeners = new Set<() => void>();
  const store: OfflineBasemap = {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load: jest.fn(async () => {}),
    download: jest.fn(async () => {}),
    remove: jest.fn(async () => {}),
  };
  const move = (next: OfflineBasemapState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };
  return { move, store };
}

const KEPT: OfflineBasemapState = {
  status: 'ready',
  style: { version: 8, sources: {}, sprite: '', glyphs: '', layers: [] } as BasemapStyle,
  bytes: 18 * 1024 * 1024,
  // Half past midnight on the phone's own clock: in any zone east of UTC the UTC date is the day
  // before, which is the day a UTC reading would wrongly print.
  downloadedAt: new Date(2026, 10, 15, 0, 30).toISOString(),
};

/**
 * The offline map (feature 6.9, ADR-075): the pilot area's map file, its sprite and its fonts,
 * downloaded to the phone so the map draws in the forest.
 */
describe('OfflineSyncScreen, the offline map', () => {
  it('offers to download the map when none is kept', async () => {
    const { store } = fakeOfflineMap({ status: 'none' });

    await render(<OfflineSyncScreen offlineMap={store} />, { wrapper: CacheProvider });

    expect(screen.getByText('Offline map')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Download offline map' }));
    expect(store.download).toHaveBeenCalledTimes(1);
  });

  it('shows how far the download has come, and offers nothing while it runs', async () => {
    const { store } = fakeOfflineMap({ status: 'downloading', done: 8, total: 20 });

    await render(<OfflineSyncScreen offlineMap={store} />, { wrapper: CacheProvider });

    expect(screen.getByText('Downloading… 40%')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Download offline map' })).not.toBeOnTheScreen();
  });

  it('says the map is on the phone, how big it is and when it came on the phone’s own clock, and offers to delete it', async () => {
    const { store } = fakeOfflineMap(KEPT);

    await render(<OfflineSyncScreen offlineMap={store} />, { wrapper: CacheProvider });

    expect(screen.getByText('Saved on this phone · 18.0 MB · 15 Nov, 00:30')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Delete offline map' }));
    expect(store.remove).toHaveBeenCalledTimes(1);
  });

  it('says so when the download failed, and offers to try again', async () => {
    const { store } = fakeOfflineMap({ status: 'failed' });

    await render(<OfflineSyncScreen offlineMap={store} />, { wrapper: CacheProvider });

    expect(
      screen.getByText('The map could not be downloaded. Check the connection and try again.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(store.download).toHaveBeenCalledTimes(1);
  });

  it('follows the download as it finishes', async () => {
    const { move, store } = fakeOfflineMap({ status: 'downloading', done: 19, total: 20 });
    await render(<OfflineSyncScreen offlineMap={store} />, { wrapper: CacheProvider });

    await act(async () => move(KEPT));

    expect(screen.getByText('Saved on this phone · 18.0 MB · 15 Nov, 00:30')).toBeOnTheScreen();
  });

  it('counts the kept map in the storage card', async () => {
    const { store } = fakeOfflineMap(KEPT);
    const measureStorage = jest.fn(async () => ({ photosBytes: 0, zoneScoresBytes: 0 }));

    await render(<OfflineSyncScreen measureStorage={measureStorage} offlineMap={store} />, {
      wrapper: CacheProvider,
    });

    expect(await screen.findByText('Offline map · 18.0 MB')).toBeOnTheScreen();
  });

  it('draws no offline map card on a build that cannot keep one', async () => {
    await render(<OfflineSyncScreen />, { wrapper: CacheProvider });

    await screen.findByText('Nothing is waiting to sync.');
    expect(screen.queryByText('Offline map')).not.toBeOnTheScreen();
  });
});
