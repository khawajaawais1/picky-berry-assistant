import AsyncStorage from '@react-native-async-storage/async-storage';

import { failureVerdict } from '@/services/api';
import { photoForm } from '@/hooks/use-analyze-photo';
import type { MediaApi } from '@/services/media/media-api';

/**
 * Photos waiting to be analysed (feature 6.4, offline photo queue).
 *
 * Analysis needs the network, but a picker in the forest has none. A photo taken offline is kept
 * here — the prepared JPEG's path plus the two ids the upload needs — and analysed on the next
 * pass. The report never waits for it: the report is saved and sent on its own, and the API
 * ties an analysis to a report by the **submission id** both carry, whichever arrives first.
 *
 * Only the JPEG's path is stored, never its bytes. The file is the pipeline's re-encoded copy
 * (EXIF and GPS gone), kept in the app's cache until analysis succeeds or the server refuses it
 * for good, then deleted. Signing out clears the queue and deletes every file.
 *
 * Plain module, deliberately: no React state here, so any caller can use it.
 */

/** Versioned key: a record whose shape changes gets a new key rather than being misread. */
export const PHOTO_QUEUE_STORAGE_KEY = 'picky.photo-queue.v1';

export type QueuedPhoto = {
  /** The upload's idempotency key, kept across retries. */
  photoId: string;
  /** The report's submission id: the analysis is saved under it. */
  submissionId: string;
  uri: string;
  name: string;
  type: string;
  /** When the photo was queued, ISO-8601. */
  queuedAt: string;
};

export type DeleteFile = (uri: string) => Promise<void>;

function parsePhoto(value: unknown): QueuedPhoto | null {
  if (typeof value !== 'object' || value === null) return null;
  const c = value as Record<string, unknown>;
  const text = (key: string) =>
    typeof c[key] === 'string' && c[key] !== '' ? (c[key] as string) : null;
  const photoId = text('photoId');
  const submissionId = text('submissionId');
  const uri = text('uri');
  const name = text('name');
  const type = text('type');
  const queuedAt = text('queuedAt');
  if (!photoId || !submissionId || !uri || !name || !type || !queuedAt) return null;
  return { photoId, submissionId, uri, name, type, queuedAt };
}

/** The queued photos, oldest first. Anything unreadable reads as not queued. */
export async function readPhotoQueue(): Promise<QueuedPhoto[]> {
  const raw = await AsyncStorage.getItem(PHOTO_QUEUE_STORAGE_KEY);
  if (raw === null) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  return parsed
    .map(parsePhoto)
    .filter((photo): photo is QueuedPhoto => photo !== null)
    .sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
}

async function write(photos: QueuedPhoto[]): Promise<void> {
  await AsyncStorage.setItem(PHOTO_QUEUE_STORAGE_KEY, JSON.stringify(photos));
}

/** Queues a photo. A write that fails rejects, so a screen never claims it was kept when it wasn't. */
export async function enqueuePhoto(photo: QueuedPhoto): Promise<void> {
  const queued = await readPhotoQueue();
  if (queued.some((candidate) => candidate.photoId === photo.photoId)) return;
  await write([...queued, photo]);
}

async function remove(photoId: string): Promise<void> {
  await write((await readPhotoQueue()).filter((photo) => photo.photoId !== photoId));
}

async function discard(photo: QueuedPhoto, deleteFile: DeleteFile): Promise<void> {
  await remove(photo.photoId);
  try {
    await deleteFile(photo.uri);
  } catch {
    // The file may already be gone (cache cleared); the queue entry is what matters.
  }
}

/** Takes one photo back off the queue (the picker removed it) and deletes its file. */
export async function dequeuePhoto(photoId: string, deleteFile: DeleteFile): Promise<void> {
  const photo = (await readPhotoQueue()).find((candidate) => candidate.photoId === photoId);
  if (photo) await discard(photo, deleteFile);
}

let flushing: Promise<void> | null = null;

/**
 * Analyses the queued photos, oldest first. A photo the API analysed, or refused for good,
 * leaves the queue and its file is deleted. The first one that should be retried (no signal, no
 * session, a 5xx or 429) stops the pass so the rest wait. One pass at a time.
 */
export function flushPhotoQueue({
  mediaApi,
  deleteFile,
}: {
  mediaApi: Pick<MediaApi, 'analyze'>;
  deleteFile: DeleteFile;
}): Promise<void> {
  if (flushing) return flushing;

  flushing = (async () => {
    for (const photo of await readPhotoQueue()) {
      let result;
      try {
        result = await mediaApi.analyze({
          photoId: photo.photoId,
          submissionId: photo.submissionId,
          form: photoForm({ uri: photo.uri, name: photo.name, type: 'image/jpeg' }),
        });
      } catch {
        // A request that can never be made (an id that is not a UUID) must not block the queue.
        await discard(photo, deleteFile);
        continue;
      }

      if (!result.ok && failureVerdict(result.error) === 'retry') return;
      await discard(photo, deleteFile);
    }
  })().finally(() => {
    flushing = null;
  });

  return flushing;
}

/** Deletes the whole queue and every file in it: what signing out calls. */
export async function clearPhotoQueue(deleteFile: DeleteFile): Promise<void> {
  const queued = await readPhotoQueue();
  await AsyncStorage.removeItem(PHOTO_QUEUE_STORAGE_KEY);
  for (const photo of queued) {
    try {
      await deleteFile(photo.uri);
    } catch {
      // As above: a missing file is already deleted.
    }
  }
}
