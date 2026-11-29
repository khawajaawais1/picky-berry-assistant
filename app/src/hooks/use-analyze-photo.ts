import { useCallback, useRef, useState } from 'react';

import type { ApiFailure } from '@/services/api';
import type { MediaApi, PhotoAnalysis } from '@/services/media/media-api';
import type { PreparedPhoto } from '@/services/media/prepare-photo';
import { newUuid } from '@/utils/uuid';

/**
 * Feature 6.4's photo hint: **one prepared photo per pick**, analysed by the API, and shown to
 * the picker as a hint only. The rating is still theirs, and a photo that cannot be analysed is
 * never a reason to lose the report — every failure here is a value the screen can print.
 *
 * **The submission id is the report's own** (`VisitReport.clientId`). The API keys a photo by
 * the submission it belongs to, so a photo analysed *before* the report is saved still lands in
 * that report's evidence when it is sent. `POST /media/analyze` accepts a submission the caller
 * owns and has not necessarily written yet (`picky-server` media.service.ts).
 *
 * **One idempotency key per photo, kept across retries.** A retry is the same upload, so the
 * server may answer with the analysis it already stored instead of running the model twice;
 * the key is reused rather than regenerated. A different photo gets a new key.
 *
 * A failure is mapped once, here, so the screen never reads HTTP statuses:
 * `413` too large, `503` unavailable, no connection offline, no session signed out, everything
 * else refused.
 */

/** `queued`: taken offline and kept on the phone; it is analysed when the connection returns. */
export type PhotoAnalysisStatus = 'analyzing' | 'done' | 'failed' | 'queued';

export type PhotoAnalysisFailure =
  /** The prepared photo is still over the API's ceiling (`413`). */
  | 'too-large'
  /** The ML service is down or cold (`503`). */
  | 'unavailable'
  /** The phone could not reach the API. */
  | 'offline'
  /** The session ended and could not be renewed. */
  | 'signed-out'
  /** The server read the upload and said no, or the app could not read its answer. */
  | 'refused';

export type AnalyzedPhoto = {
  /** The upload's idempotency key; also the row's identity while it is on screen. */
  photoId: string;
  photo: PreparedPhoto;
  status: PhotoAnalysisStatus;
  analysis: PhotoAnalysis | null;
  failure: PhotoAnalysisFailure | null;
};

/** What the offline queue needs to analyse a photo later. */
export type QueuedPhotoInput = {
  photoId: string;
  submissionId: string;
  photo: PreparedPhoto;
};

export type AnalyzePhotoOptions = {
  /** The report's submission id: `POST /media/analyze?submission_id=…`. */
  submissionId: string;
  mediaApi: Pick<MediaApi, 'analyze'>;
  /** A fresh upload key per photo; `newUuid` in the app, a counter in tests. */
  newPhotoId?: () => string;
  /**
   * Keeps a photo that could not be analysed for want of a connection, to analyse it later. When
   * it is absent, or it rejects, the photo is shown as an offline failure instead.
   */
  queuePhoto?: (queued: QueuedPhotoInput) => Promise<void>;
  /** Takes a queued photo back out when the picker removes it. */
  unqueuePhoto?: (photoId: string) => Promise<void>;
};

export type AnalyzePhoto = {
  photos: readonly AnalyzedPhoto[];
  /** Prepares a photo for analysis and starts it at once. */
  add: (photo: PreparedPhoto) => void;
  /** Sends a failed photo again, with the key it already used. */
  retry: (photoId: string) => void;
  /** Takes a photo back off the report. */
  remove: (photoId: string) => void;
};

/**
 * The file part React Native's `FormData` streams for an upload: a URI, a filename and a
 * content type. Kept as its own value so the payload is testable as data — the platform's
 * `FormData` is thin glue around it, and the DOM type's `Blob` is what RN's implementation
 * takes at runtime.
 */
export function photoPart(photo: Pick<PreparedPhoto, 'uri' | 'name' | 'type'>): {
  uri: string;
  name: string;
  type: string;
} {
  return { uri: photo.uri, name: photo.name, type: photo.type };
}

/** The multipart body `POST /media/analyze` reads the photo from. */
export function photoForm(photo: Pick<PreparedPhoto, 'uri' | 'name' | 'type'>): FormData {
  const form = new FormData();
  form.append('photo', photoPart(photo) as unknown as Blob);
  return form;
}

function failureFor(error: ApiFailure): PhotoAnalysisFailure {
  switch (error.kind) {
    case 'network':
      return 'offline';
    case 'unauthenticated':
      return 'signed-out';
    case 'unconfigured':
      return 'unavailable';
    case 'invalid-response':
      return 'refused';
    case 'http':
      if (error.status === 413) return 'too-large';
      if (error.status === 503) return 'unavailable';
      return 'refused';
  }
}

export function useAnalyzePhoto({
  submissionId,
  mediaApi,
  newPhotoId = newUuid,
  queuePhoto,
  unqueuePhoto,
}: AnalyzePhotoOptions): AnalyzePhoto {
  const [photos, setPhotos] = useState<readonly AnalyzedPhoto[]>([]);
  /**
   * The same list, readable synchronously: `retry` has to find the photo's key before it can
   * start the request, and a state updater only runs when React flushes.
   */
  const current = useRef<readonly AnalyzedPhoto[]>([]);

  const commit = useCallback((next: readonly AnalyzedPhoto[]) => {
    current.current = next;
    setPhotos(next);
  }, []);

  const patch = useCallback(
    (photoId: string, changes: Partial<AnalyzedPhoto>) => {
      commit(
        current.current.map((photo) =>
          photo.photoId === photoId ? { ...photo, ...changes } : photo,
        ),
      );
    },
    [commit],
  );

  const analyze = useCallback(
    async (photoId: string, photo: PreparedPhoto) => {
      let result;
      try {
        result = await mediaApi.analyze({ photoId, submissionId, form: photoForm(photo) });
      } catch {
        // A programming error (an id that is not a UUID) or a platform fetch that threw. The
        // report still has to be saveable, so the photo is named as refused rather than thrown.
        patch(photoId, { status: 'failed', analysis: null, failure: 'refused' });
        return;
      }

      if (result.ok) {
        patch(photoId, { status: 'done', analysis: result.data, failure: null });
        return;
      }

      const failure = failureFor(result.error);
      if (failure === 'offline' && queuePhoto) {
        try {
          await queuePhoto({ photoId, submissionId, photo });
          patch(photoId, { status: 'queued', analysis: null, failure: null });
          return;
        } catch {
          // Not kept: say so as the offline failure, the report is still saveable.
        }
      }

      patch(photoId, { status: 'failed', analysis: null, failure });
    },
    [mediaApi, patch, queuePhoto, submissionId],
  );

  const add = useCallback(
    (photo: PreparedPhoto) => {
      const photoId = newPhotoId();
      commit([
        ...current.current,
        { photoId, photo, status: 'analyzing', analysis: null, failure: null },
      ]);
      void analyze(photoId, photo);
    },
    [analyze, commit, newPhotoId],
  );

  const retry = useCallback(
    (photoId: string) => {
      const photo = current.current.find((candidate) => candidate.photoId === photoId);
      if (!photo) return;

      patch(photoId, { status: 'analyzing', failure: null });
      void analyze(photoId, photo.photo);
    },
    [analyze, patch],
  );

  const remove = useCallback(
    (photoId: string) => {
      const removed = current.current.find((photo) => photo.photoId === photoId);
      commit(current.current.filter((photo) => photo.photoId !== photoId));
      if (removed?.status === 'queued') void unqueuePhoto?.(photoId).catch(() => undefined);
    },
    [commit, unqueuePhoto],
  );

  return { photos, add, retry, remove };
}
