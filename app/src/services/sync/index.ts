import { createSyncCoordinator, type SyncCoordinator } from './sync-coordinator';

export * from './sync-coordinator';
export { SyncTriggers, type SyncTriggersProps } from './sync-triggers';

/** The app's one coordinator: the queues register with it, the shell's triggers run it. */
export const appSync: SyncCoordinator = createSyncCoordinator();
export { readWaitingCounts, type WaitingCounts } from './waiting';
