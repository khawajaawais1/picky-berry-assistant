/**
 * One place that sends everything the phone saved while it had no signal (feature 6.9).
 *
 * Each on-device queue registers how it sends itself; the coordinator decides when and in what
 * order. Plain module, deliberately: no React here, so any caller can use it.
 */

/** The queues, in the order a pass sends them. */
export const SYNC_ORDER = ['visits', 'photos', 'reports'] as const;

export type SyncTaskName = (typeof SYNC_ORDER)[number];

/** Sends one queue. It resolves when the pass is done with it, whatever it could send. */
export type SyncTask = () => Promise<void>;

/**
 * What one pass did. A queue in `failed` threw, which a queue only does when it could not read or
 * write its own storage: a request the network lost is not a failure, the entry simply waits.
 */
export type SyncPass = {
  failed: SyncTaskName[];
  /** When the pass ended, ISO-8601. Kept in memory only: nothing about a pass is stored. */
  finishedAt: string;
};

export type SyncListener = (pass: SyncPass) => void;

export type SyncCoordinator = {
  /** Adds a queue to every pass. Returns what removes it again. */
  register(name: SyncTaskName, task: SyncTask): () => void;
  /** Sends every registered queue. One queue failing does not stop the others. */
  sync(): Promise<SyncPass>;
  /** The pass that finished last since the app started, or `null` before the first. */
  lastPass(): SyncPass | null;
  /** Hears about every pass as it finishes. Returns what stops it. */
  subscribe(listener: SyncListener): () => void;
};

export type SyncCoordinatorOptions = {
  /** The clock a pass is stamped with. */
  now?: () => Date;
};

export function createSyncCoordinator({
  now = () => new Date(),
}: SyncCoordinatorOptions = {}): SyncCoordinator {
  const tasks = new Map<SyncTaskName, SyncTask>();
  const listeners = new Set<SyncListener>();
  let last: SyncPass | null = null;
  let running: Promise<SyncPass> | null = null;
  let followUp: Promise<SyncPass> | null = null;

  async function pass(): Promise<SyncPass> {
    const failed: SyncTaskName[] = [];
    for (const name of SYNC_ORDER) {
      const task = tasks.get(name);
      if (!task) continue;
      try {
        await task();
      } catch {
        failed.push(name);
      }
    }
    last = { failed, finishedAt: now().toISOString() };
    for (const listener of [...listeners]) listener(last);
    return last;
  }

  function start(): Promise<SyncPass> {
    running = pass().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    register(name, task) {
      tasks.set(name, task);
      return () => {
        // A queue registered again since (a remount) keeps its newer registration.
        if (tasks.get(name) === task) tasks.delete(name);
      };
    },

    sync() {
      if (!running) return start();
      // A pass is running and may have read a queue before its newest entry was saved, so the
      // requests made meanwhile share one more pass after it, rather than starting their own.
      followUp ??= running.then(() => {
        followUp = null;
        return start();
      });
      return followUp;
    },

    lastPass() {
      return last;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
