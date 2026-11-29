import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { newUuid } from '@/utils/uuid';

import { YIELD_RATINGS, validateReport, type VisitReport, type YieldRating } from './visit-report';

// Metro resolves `index.web.ts` for the web build, so `expo-sqlite` never reaches that bundle.
import {
  clearReportOutbox,
  enqueueReportOutbox,
  openReportDatabase,
  readReportOutbox,
  removeQueuedReportOutbox,
  type ReportDatabase,
} from './report-outbox';

/**
 * The phone's database, or `null` where there is none: the web build, and the unit suite, where
 * `expo-sqlite` cannot open. Only then does the queue live in AsyncStorage alone.
 */
function deviceDatabase(): ReportDatabase | null {
  if (Platform.OS === 'web') return null;
  try {
    return openReportDatabase();
  } catch {
    return null;
  }
}

/**
 * The queue of visit reports waiting to reach the server — frame 10's “Save report offline”.
 *
 * The design promises exactly this (“Your visit and report stay on this phone and sync when
 * you're online”), and it is the first half of the offline slice: capture must work without
 * the network (ADR-005). What it deliberately does **not** do is sync: there is no backend,
 * no account and no transport, so an entry stays on this device until something can carry it.
 *
 * Plain storage, deliberately: no React here, so any caller can use it.
 *
 * The four questions AGENTS.md §11 asks of every stored field:
 *
 * - **Who may read it** — this app, on this device. No server call carries it, nothing else on
 *   the device is given access to it, and no third party is involved (ADR-014's processor and
 *   EEA rules are untouched by a local write).
 * - **How the user gets a copy** — **frame 13's sync centre lists it** (`features/offline`, the
 *   screen at `/downloads`), and frame 11's visit history lists it too (`features/discover`, the
 *   season screen at `/visits`). What the app keeps about a visit is therefore readable on the
 *   device that holds it, with the visit's own values. An export is still the missing half of
 *   portability (PROJECT.md carries it), which is why this paragraph names the screen rather than
 *   claiming the field is finished.
 * - **How it is corrected** — the picker's own input is the only content, and the screen that
 *   writes it validates it first. There is no edit path for an entry once queued: the queue is
 *   write-then-sync, and the frame draws no editing.
 * - **How it is deleted** — `clearReportQueue()`, which signing out calls (it is exported and
 *   tested for that purpose), and uninstalling the app, which removes the whole store.
 *
 * Retention: entries are transient by intent — they are removed when the server accepts them
 * (a transport that does not exist yet, ADR-005) — and the 12-month rule (ADR-014) applies to
 * the server-side copy this queue exists to produce, not to the queue itself.
 */

/** Versioned key: a record whose shape changes gets a new key rather than being misread. */
export const REPORT_QUEUE_STORAGE_KEY = 'picky.report-queue.v1';

export {
  YIELD_RATING_MAX,
  YIELD_RATINGS,
  validateReport,
  type VisitReport,
  type YieldRating,
} from './visit-report';

/** Reads one stored entry strictly: anything the app cannot understand is not a report. */
function parseReport(value: unknown): VisitReport | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const candidate = value as Record<string, unknown>;
  const { amountText, minutes, recordedAt, speciesId, yieldRating, zoneId } = candidate;
  const optional = (key: 'clientId' | 'visitId' | 'zoneName') =>
    typeof candidate[key] === 'string' && candidate[key] !== ''
      ? { [key]: candidate[key] as string }
      : {};

  if (
    typeof zoneId !== 'string' ||
    zoneId === '' ||
    typeof speciesId !== 'string' ||
    speciesId === '' ||
    typeof yieldRating !== 'number' ||
    !YIELD_RATINGS.includes(yieldRating as YieldRating) ||
    !Number.isInteger(yieldRating) ||
    typeof amountText !== 'string' ||
    typeof minutes !== 'number' ||
    !Number.isInteger(minutes) ||
    minutes < 0 ||
    typeof recordedAt !== 'string' ||
    recordedAt === '' ||
    Number.isNaN(Date.parse(recordedAt))
  ) {
    return null;
  }

  return {
    amountText,
    minutes,
    recordedAt,
    speciesId,
    yieldRating: yieldRating as YieldRating,
    zoneId,
    ...optional('clientId'),
    ...optional('visitId'),
    ...optional('zoneName'),
  };
}

/**
 * The queued reports, oldest first. A stored value the app cannot understand — a truncated
 * write, a hand-edited file, a shape from another version — reads as an empty queue, and
 * entries individually unreadable are dropped rather than making the whole queue unreadable;
 * what must never happen is a broken entry being read as a report.
 */
async function readStoredQueue(): Promise<VisitReport[]> {
  const raw = await AsyncStorage.getItem(REPORT_QUEUE_STORAGE_KEY);

  if (raw === null) {
    return [];
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    // The one swallowed error in this module, and deliberately so: the alternative is a crash
    // whose whole content is a queue the app can simply start again.
    return [];
  }

  if (!Array.isArray(parsed)) {
    return [];
  }

  return parsed.map(parseReport).filter((report): report is VisitReport => report !== null);
}

/**
 * The queued reports, oldest first: what the phone's database holds, plus what AsyncStorage holds —
 * the whole queue on the web, and on a phone the reports a build from before the database left
 * there, or one the database could not take. A report in both is read once.
 */
export async function readReportQueue(): Promise<VisitReport[]> {
  const stored = await readStoredQueue();
  const db = deviceDatabase();
  if (db === null) return stored;

  const saved = await readReportOutbox(db);
  const known = new Set(saved.map((report) => report.clientId));
  return [...saved, ...stored.filter((report) => !known.has(report.clientId))].sort((a, b) =>
    a.recordedAt.localeCompare(b.recordedAt),
  );
}

/**
 * Appends a report to the queue and hands back the queue as it now stands. A write that
 * fails rejects: a screen must never tell the picker their report was kept when it wasn't.
 */
export async function enqueueReport(report: VisitReport): Promise<VisitReport[]> {
  validateReport(report);

  // The durable SQLite outbox owns report storage on a phone (feature 6.9). Web has no native
  // SQLite, so it keeps the AsyncStorage queue; the unit suite exercises that path too. A phone
  // whose database will not take the report keeps it in AsyncStorage rather than losing it, and
  // `readReportQueue` reads both.
  const db = deviceDatabase();
  if (db !== null) {
    try {
      await enqueueReportOutbox(db, report);
      return await readReportQueue();
    } catch {
      // Falls through to AsyncStorage below.
    }
  }

  const queued = [
    ...(await readStoredQueue()),
    { ...report, clientId: report.clientId ?? newUuid() },
  ];
  await AsyncStorage.setItem(REPORT_QUEUE_STORAGE_KEY, JSON.stringify(queued));
  return readReportQueue();
}

/**
 * Deletes the whole queue, from both stores: the user's way out, and what signing out calls. A
 * database that cannot be emptied rejects, so nothing claims the reports were deleted.
 */
export async function clearReportQueue(): Promise<void> {
  const db = deviceDatabase();
  if (db !== null) await clearReportOutbox(db);
  await AsyncStorage.removeItem(REPORT_QUEUE_STORAGE_KEY);
}

/**
 * Takes one report off the queue once the API has it (or has refused it for good), from whichever
 * store holds it, and hands back the queue as it now stands.
 */
export async function removeQueuedReport(clientId: string): Promise<VisitReport[]> {
  const db = deviceDatabase();
  if (db !== null) await removeQueuedReportOutbox(db, clientId);

  const stored = await readStoredQueue();
  const remaining = stored.filter((report) => report.clientId !== clientId);
  if (remaining.length !== stored.length) {
    await AsyncStorage.setItem(REPORT_QUEUE_STORAGE_KEY, JSON.stringify(remaining));
  }
  return readReportQueue();
}
