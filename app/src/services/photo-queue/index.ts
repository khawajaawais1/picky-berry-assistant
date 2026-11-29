import * as FileSystem from 'expo-file-system/legacy';

import { appMediaApi } from '@/services/media';
import type { QueuedPhotoInput } from '@/hooks/use-analyze-photo';

import {
  clearPhotoQueue,
  dequeuePhoto,
  enqueuePhoto,
  flushPhotoQueue,
  type DeleteFile,
} from './photo-queue';

export * from './photo-queue';

/** Deletes a queued photo's JPEG; a file that is already gone is not an error. */
export const deletePhotoFile: DeleteFile = (uri) =>
  FileSystem.deleteAsync(uri, { idempotent: true });

/** Keeps a photo taken offline, to analyse it when the connection returns. */
export function queueAnalysisPhoto({ photoId, submissionId, photo }: QueuedPhotoInput) {
  return enqueuePhoto({
    photoId,
    submissionId,
    uri: photo.uri,
    name: photo.name,
    type: photo.type,
    queuedAt: new Date().toISOString(),
  });
}

export const unqueueAnalysisPhoto = (photoId: string) => dequeuePhoto(photoId, deletePhotoFile);

/** Analyses the photos queued offline, with the app's media client. */
export const flushAppPhotoQueue = () =>
  flushPhotoQueue({ mediaApi: appMediaApi, deleteFile: deletePhotoFile });

/** What signing out calls. */
export const clearAppPhotoQueue = () => clearPhotoQueue(deletePhotoFile);
