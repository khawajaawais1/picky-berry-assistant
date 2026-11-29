import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ApiResult } from '@/services/api';
import type { MediaApi, PhotoAnalysis } from '@/services/media/media-api';

import {
  clearPhotoQueue,
  dequeuePhoto,
  enqueuePhoto,
  flushPhotoQueue,
  readPhotoQueue,
  type QueuedPhoto,
} from '../photo-queue';

const PHOTO: QueuedPhoto = {
  photoId: '00000000-0000-4000-8000-0000000000a1',
  submissionId: '00000000-0000-4000-8000-0000000000b1',
  uri: 'file:///cache/one.jpg',
  name: 'feedback-photo.jpg',
  type: 'image/jpeg',
  queuedAt: '2026-11-29T10:00:00.000Z',
};
const SECOND: QueuedPhoto = {
  ...PHOTO,
  photoId: '00000000-0000-4000-8000-0000000000a2',
  uri: 'file:///cache/two.jpg',
  queuedAt: '2026-11-29T10:01:00.000Z',
};

const ANALYSIS: PhotoAnalysis = {
  photoId: PHOTO.photoId,
  submissionId: PHOTO.submissionId,
  counts: { bilberry: 4 },
  total: 4,
  modelVersion: 'v1',
};

const ok: ApiResult<PhotoAnalysis> = { ok: true, status: 200, data: ANALYSIS };
const failure = (error: Extract<ApiResult<never>, { ok: false }>['error']) =>
  ({ ok: false, error }) as ApiResult<PhotoAnalysis>;

function mediaAnswering(...answers: (ApiResult<PhotoAnalysis> | Error)[]) {
  const analyze = jest.fn(async () => {
    const next = answers.shift() ?? ok;
    if (next instanceof Error) throw next;
    return next;
  });
  return { api: { analyze } as Pick<MediaApi, 'analyze'>, analyze };
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('the offline photo queue', () => {
  it('keeps a queued photo across a restart, oldest first', async () => {
    await enqueuePhoto(SECOND);
    await enqueuePhoto(PHOTO);

    expect((await readPhotoQueue()).map((p) => p.photoId)).toEqual([PHOTO.photoId, SECOND.photoId]);
  });

  it('does not queue the same photo twice', async () => {
    await enqueuePhoto(PHOTO);
    await enqueuePhoto(PHOTO);

    expect(await readPhotoQueue()).toHaveLength(1);
  });

  it('analyses a queued photo under its own key and report, then removes it and its file', async () => {
    await enqueuePhoto(PHOTO);
    const { api, analyze } = mediaAnswering(ok);
    const deleteFile = jest.fn().mockResolvedValue(undefined);

    await flushPhotoQueue({ mediaApi: api, deleteFile });

    expect(analyze).toHaveBeenCalledTimes(1);
    expect(analyze).toHaveBeenCalledWith(
      expect.objectContaining({ photoId: PHOTO.photoId, submissionId: PHOTO.submissionId }),
    );
    expect(deleteFile).toHaveBeenCalledWith(PHOTO.uri);
    expect(await readPhotoQueue()).toEqual([]);
  });

  it('keeps the photo and stops the pass while the phone is offline', async () => {
    await enqueuePhoto(PHOTO);
    await enqueuePhoto(SECOND);
    const { api, analyze } = mediaAnswering(failure({ kind: 'network' }));
    const deleteFile = jest.fn();

    await flushPhotoQueue({ mediaApi: api, deleteFile });

    expect(analyze).toHaveBeenCalledTimes(1);
    expect(deleteFile).not.toHaveBeenCalled();
    expect(await readPhotoQueue()).toHaveLength(2);
  });

  it('keeps the photo when the ML service is unavailable (503)', async () => {
    await enqueuePhoto(PHOTO);
    const { api } = mediaAnswering(
      failure({ kind: 'http', status: 503, code: null, requestId: null }),
    );

    await flushPhotoQueue({ mediaApi: api, deleteFile: jest.fn() });

    expect(await readPhotoQueue()).toHaveLength(1);
  });

  it('drops a photo the server refused for good (413), deleting its file, and goes on', async () => {
    await enqueuePhoto(PHOTO);
    await enqueuePhoto(SECOND);
    const { api, analyze } = mediaAnswering(
      failure({ kind: 'http', status: 413, code: 'PHOTO_TOO_LARGE', requestId: null }),
      ok,
    );
    const deleteFile = jest.fn().mockResolvedValue(undefined);

    await flushPhotoQueue({ mediaApi: api, deleteFile });

    expect(analyze).toHaveBeenCalledTimes(2);
    expect(deleteFile).toHaveBeenCalledTimes(2);
    expect(await readPhotoQueue()).toEqual([]);
  });

  it('drops a photo whose request can never be made, so it cannot block the queue', async () => {
    await enqueuePhoto(PHOTO);
    await enqueuePhoto(SECOND);
    const { api, analyze } = mediaAnswering(new RangeError('an idempotency key is a UUID'), ok);

    await flushPhotoQueue({ mediaApi: api, deleteFile: jest.fn().mockResolvedValue(undefined) });

    expect(analyze).toHaveBeenCalledTimes(2);
    expect(await readPhotoQueue()).toEqual([]);
  });

  it('still empties the queue when a file cannot be deleted', async () => {
    await enqueuePhoto(PHOTO);
    const { api } = mediaAnswering(ok);

    await flushPhotoQueue({
      mediaApi: api,
      deleteFile: jest.fn().mockRejectedValue(new Error('gone already')),
    });

    expect(await readPhotoQueue()).toEqual([]);
  });

  it('runs one pass at a time, so a photo is not analysed twice', async () => {
    await enqueuePhoto(PHOTO);
    const { api, analyze } = mediaAnswering(ok);
    const deleteFile = jest.fn().mockResolvedValue(undefined);

    await Promise.all([
      flushPhotoQueue({ mediaApi: api, deleteFile }),
      flushPhotoQueue({ mediaApi: api, deleteFile }),
    ]);

    expect(analyze).toHaveBeenCalledTimes(1);
  });

  it('clears the queue and every file when the picker signs out', async () => {
    await enqueuePhoto(PHOTO);
    await enqueuePhoto(SECOND);
    const deleteFile = jest.fn().mockResolvedValue(undefined);

    await clearPhotoQueue(deleteFile);

    expect(deleteFile).toHaveBeenCalledTimes(2);
    expect(await readPhotoQueue()).toEqual([]);
  });

  it('takes a photo back off the queue, with its file, when the picker removes it', async () => {
    await enqueuePhoto(PHOTO);
    await enqueuePhoto(SECOND);
    const deleteFile = jest.fn().mockResolvedValue(undefined);

    await dequeuePhoto(PHOTO.photoId, deleteFile);

    expect(deleteFile).toHaveBeenCalledWith(PHOTO.uri);
    expect((await readPhotoQueue()).map((p) => p.photoId)).toEqual([SECOND.photoId]);
  });
});
