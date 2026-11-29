import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { flushAppPhotoQueue } from '@/services/photo-queue';
import { appReportsApi, flushReportQueue } from '@/services/reports';
import { appSync, type SyncCoordinator } from '@/services/sync';

export type ReportSyncProps = {
  /** Where the queues register. Defaults to the app's coordinator. */
  sync?: Pick<SyncCoordinator, 'register'>;
};

/**
 * Adds the photos and reports this phone queued while it had no signal to every sync pass
 * (feature 6.9). When a pass runs is the shell's `SyncTriggers`' decision: on launch, when the
 * connection returns and when the app comes back to the foreground. A pass that cannot reach the
 * API leaves the queue for the next one. It draws nothing.
 */
export function ReportSync({ sync = appSync }: ReportSyncProps) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const unregisterPhotos = sync.register('photos', flushAppPhotoQueue);
    const unregisterReports = sync.register('reports', async () => {
      await flushReportQueue(appReportsApi);
      await queryClient.invalidateQueries({ queryKey: ['me'] });
    });

    return () => {
      unregisterPhotos();
      unregisterReports();
    };
  }, [queryClient, sync]);

  return null;
}
