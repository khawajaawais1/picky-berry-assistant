import { render } from '@testing-library/react-native';

import { flushAppPhotoQueue } from '@/services/photo-queue';
import { QueryProvider } from '@/services/query-client';
import { flushReportQueue } from '@/services/reports';
import { createSyncCoordinator } from '@/services/sync';

import { ReportSync } from '../report-sync';

jest.mock('@/services/reports', () => ({
  appReportsApi: { send: jest.fn() },
  flushReportQueue: jest.fn(),
}));

jest.mock('@/services/photo-queue', () => ({
  flushAppPhotoQueue: jest.fn(),
}));

const flushReports = jest.mocked(flushReportQueue);
const flushPhotos = jest.mocked(flushAppPhotoQueue);

describe('ReportSync', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    flushReports.mockResolvedValue(undefined);
    flushPhotos.mockResolvedValue(undefined);
  });

  it('adds the queued photos and reports to every sync pass, and draws nothing', async () => {
    const sync = createSyncCoordinator();

    const { toJSON } = await render(<ReportSync sync={sync} />, { wrapper: QueryProvider });
    await sync.sync();

    expect(flushPhotos).toHaveBeenCalledTimes(1);
    expect(flushReports).toHaveBeenCalledTimes(1);
    expect(toJSON()).toBeNull();
  });

  it('does not send on its own: the pass decides when', async () => {
    await render(<ReportSync sync={createSyncCoordinator()} />, { wrapper: QueryProvider });

    expect(flushPhotos).not.toHaveBeenCalled();
    expect(flushReports).not.toHaveBeenCalled();
  });

  it('names the reports queue as failed when its storage fails, without stopping the pass', async () => {
    const sync = createSyncCoordinator();
    flushReports.mockRejectedValue(new Error('storage unreadable'));

    await render(<ReportSync sync={sync} />, { wrapper: QueryProvider });

    expect((await sync.sync()).failed).toEqual(['reports']);
  });

  it('leaves the passes once it unmounts', async () => {
    const sync = createSyncCoordinator();

    const view = await render(<ReportSync sync={sync} />, { wrapper: QueryProvider });
    await view.unmount();
    await sync.sync();

    expect(flushPhotos).not.toHaveBeenCalled();
    expect(flushReports).not.toHaveBeenCalled();
  });
});
