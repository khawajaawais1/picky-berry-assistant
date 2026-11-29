/**
 * Public API of the `offline` feature.
 *
 * One screen: frame 13's sync centre, which is the app's own answer to “what is still on this
 * phone?” — the report queue screen 10 writes read back where the design lists it. The feature
 * owns the vocabulary a queued report is printed with (`domain/queued-reports.ts`).
 *
 * It also shows what else is waiting (visits, photos), when the last sync ran, and how much room the
 * offline data takes, and sends everything through the app's sync (feature 6.9). There is no tile
 * cache and no forecast download behind this frame yet, so the parts of it that would claim one are
 * not drawn; PROJECT.md records each of them.
 */
export { OfflineSyncScreen, type OfflineSyncScreenProps } from './components/offline-sync-screen';
export { queuedReportRows, waitingLabelKey, type QueuedReportRow } from './domain/queued-reports';
export { appMeasureStorageUse } from './services/app-storage-use';
export type { StorageUse } from './services/storage-use';
