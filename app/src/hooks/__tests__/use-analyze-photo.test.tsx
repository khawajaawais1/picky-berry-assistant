import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { ApiFailure, ApiResult } from '@/services/api';
import type { AnalyzePhotoInput, MediaApi, PhotoAnalysis } from '@/services/media/media-api';
import type { PreparedPhoto } from '@/services/media/prepare-photo';

import { photoForm, photoPart, useAnalyzePhoto, type QueuedPhotoInput } from '../use-analyze-photo';

/**
 * Feature 6.4's photo hint: the phone sends one prepared photo per pick, the API answers with
 * what it detected, and the answer is a hint only — the picker's own rating still decides.
 *
 * The tests cover the contract the screen depends on: the report's own submission id, one
 * idempotency key per photo that survives a retry, and a failure that is a value rather than a
 * throw, because a report must still be saveable when its photo cannot be analysed.
 */

const SUBMISSION_ID = '00000000-0000-4000-8000-0000000000aa';

const PHOTO: PreparedPhoto = {
  uri: 'file:///cache/one.jpg',
  name: 'feedback-photo.jpg',
  type: 'image/jpeg',
  width: 1280,
  height: 960,
  size: 420_000,
};

const SECOND_PHOTO: PreparedPhoto = { ...PHOTO, uri: 'file:///cache/two.jpg' };

type Analyze = MediaApi['analyze'];

function analysis(overrides: Partial<PhotoAnalysis> = {}): PhotoAnalysis {
  return {
    photoId: 'photo-1',
    submissionId: SUBMISSION_ID,
    counts: { bilberry: 3 },
    total: 3,
    modelVersion: 'v1',
    ...overrides,
  };
}

function recordingApi(
  result: ApiResult<PhotoAnalysis> = { ok: true, status: 201, data: analysis() },
) {
  const analyze: jest.MockedFunction<Analyze> = jest.fn(
    async (_input: AnalyzePhotoInput): Promise<ApiResult<PhotoAnalysis>> => result,
  );
  return { analyze };
}

function failure(error: ApiFailure): ApiResult<PhotoAnalysis> {
  return { ok: false, error };
}

function photoIds() {
  let count = 0;
  const created: string[] = [];
  return {
    next: () => {
      count += 1;
      const id = `00000000-0000-4000-8000-00000000000${count}`;
      created.push(id);
      return id;
    },
    get first(): string {
      return created[0]!;
    },
  };
}

async function renderAnalysis(
  api: Pick<MediaApi, 'analyze'>,
  ids = photoIds(),
  queuePhoto?: (queued: QueuedPhotoInput) => Promise<void>,
  unqueuePhoto?: (photoId: string) => Promise<void>,
) {
  const hook = await renderHook(() =>
    useAnalyzePhoto({
      submissionId: SUBMISSION_ID,
      mediaApi: api,
      newPhotoId: ids.next,
      queuePhoto,
      unqueuePhoto,
    }),
  );
  return { ...hook, ids };
}

describe('photoForm', () => {
  it('sends the prepared file under the photo field, as the file part RN streams', () => {
    expect(photoPart(PHOTO)).toEqual({
      uri: PHOTO.uri,
      name: 'feedback-photo.jpg',
      type: 'image/jpeg',
    });
    expect(photoForm(PHOTO)).toBeInstanceOf(FormData);
  });
});

describe('useAnalyzePhoto', () => {
  it('shows the counts the analysis found', async () => {
    const api = recordingApi();
    const { result } = await renderAnalysis(api);

    await act(async () => {
      result.current.add(PHOTO);
    });

    await waitFor(() => expect(result.current.photos[0]?.status).toBe('done'));
    expect(result.current.photos[0]?.analysis?.total).toBe(3);
    expect(result.current.photos[0]?.analysis?.counts).toEqual({ bilberry: 3 });
    expect(result.current.photos[0]?.failure).toBeNull();
  });

  it('sends the report’s submission id and a fresh idempotency key', async () => {
    const api = recordingApi();
    const { result, ids } = await renderAnalysis(api);

    await act(async () => {
      result.current.add(PHOTO);
    });

    await waitFor(() => expect(result.current.photos[0]?.status).toBe('done'));
    expect(api.analyze).toHaveBeenCalledWith(
      expect.objectContaining({ submissionId: SUBMISSION_ID, photoId: ids.first }),
    );
  });

  it('names a photo over the ceiling as too large', async () => {
    const api = recordingApi(
      failure({ kind: 'http', status: 413, code: 'PHOTO_TOO_LARGE', requestId: null }),
    );
    const { result } = await renderAnalysis(api);

    await act(async () => {
      result.current.add(PHOTO);
    });

    await waitFor(() => expect(result.current.photos[0]?.status).toBe('failed'));
    expect(result.current.photos[0]?.failure).toBe('too-large');
  });

  it('names a stopped ML service as unavailable', async () => {
    const api = recordingApi(
      failure({ kind: 'http', status: 503, code: 'ML_UNAVAILABLE', requestId: null }),
    );
    const { result } = await renderAnalysis(api);

    await act(async () => {
      result.current.add(PHOTO);
    });

    await waitFor(() => expect(result.current.photos[0]?.failure).toBe('unavailable'));
  });

  it('names no connection as offline', async () => {
    const api = recordingApi(failure({ kind: 'network' }));
    const { result } = await renderAnalysis(api);

    await act(async () => {
      result.current.add(PHOTO);
    });

    await waitFor(() => expect(result.current.photos[0]?.failure).toBe('offline'));
  });

  it('names a session the API refused as signed out', async () => {
    const api = recordingApi(failure({ kind: 'unauthenticated' }));
    const { result } = await renderAnalysis(api);

    await act(async () => {
      result.current.add(PHOTO);
    });

    await waitFor(() => expect(result.current.photos[0]?.failure).toBe('signed-out'));
  });

  it('names an unconfigured build as unavailable', async () => {
    const api = recordingApi(failure({ kind: 'unconfigured' }));
    const { result } = await renderAnalysis(api);

    await act(async () => {
      result.current.add(PHOTO);
    });

    await waitFor(() => expect(result.current.photos[0]?.failure).toBe('unavailable'));
  });

  it('names an unreadable answer and an unexpected refusal as refused', async () => {
    const unreadable = recordingApi(failure({ kind: 'invalid-response', status: 200 }));
    const first = await renderAnalysis(unreadable);
    await act(async () => {
      first.result.current.add(PHOTO);
    });
    await waitFor(() => expect(first.result.current.photos[0]?.failure).toBe('refused'));

    const refused = recordingApi(
      failure({ kind: 'http', status: 500, code: null, requestId: null }),
    );
    const second = await renderAnalysis(refused);
    await act(async () => {
      second.result.current.add(PHOTO);
    });
    await waitFor(() => expect(second.result.current.photos[0]?.failure).toBe('refused'));
  });

  it('names a request that threw as refused, so the report can still be saved', async () => {
    const analyze: jest.MockedFunction<Analyze> = jest.fn(
      async (_input: AnalyzePhotoInput): Promise<ApiResult<PhotoAnalysis>> => {
        throw new RangeError('an idempotency key is a UUID');
      },
    );
    const { result } = await renderAnalysis({ analyze });

    await act(async () => {
      result.current.add(PHOTO);
    });

    await waitFor(() => expect(result.current.photos[0]?.failure).toBe('refused'));
  });

  it('retries a failed photo with the same idempotency key', async () => {
    const api = recordingApi();
    api.analyze
      .mockResolvedValueOnce(failure({ kind: 'network' }))
      .mockResolvedValueOnce({ ok: true, status: 201, data: analysis() });
    const { result } = await renderAnalysis(api);

    await act(async () => {
      result.current.add(PHOTO);
    });
    await waitFor(() => expect(result.current.photos[0]?.failure).toBe('offline'));

    const { photoId } = result.current.photos[0]!;
    await act(async () => {
      result.current.retry(photoId);
    });

    await waitFor(() => expect(result.current.photos[0]?.status).toBe('done'));
    expect(api.analyze).toHaveBeenCalledTimes(2);
    expect(api.analyze.mock.calls[1]![0].photoId).toBe(photoId);
    expect(result.current.photos[0]?.failure).toBeNull();
  });

  it('gives each photo its own key', async () => {
    const api = recordingApi();
    const { result, ids } = await renderAnalysis(api);

    await act(async () => {
      result.current.add(PHOTO);
      result.current.add(SECOND_PHOTO);
    });

    await waitFor(() => expect(result.current.photos).toHaveLength(2));
    expect(result.current.photos[0]!.photoId).not.toBe(result.current.photos[1]!.photoId);
    expect(result.current.photos[0]!.photoId).toBe(ids.first);
  });

  it('keeps one photo’s failure from naming the other', async () => {
    const api = recordingApi();
    api.analyze
      .mockResolvedValueOnce(failure({ kind: 'network' }))
      .mockResolvedValueOnce({ ok: true, status: 201, data: analysis({ total: 7 }) });
    const { result } = await renderAnalysis(api);

    await act(async () => {
      result.current.add(PHOTO);
      result.current.add(SECOND_PHOTO);
    });

    await waitFor(() => expect(result.current.photos[1]?.status).toBe('done'));
    expect(result.current.photos[0]?.failure).toBe('offline');
    expect(result.current.photos[1]?.analysis?.total).toBe(7);
  });

  it('drops a photo the picker took back', async () => {
    const api = recordingApi();
    const { result } = await renderAnalysis(api);

    await act(async () => {
      result.current.add(PHOTO);
    });
    await waitFor(() => expect(result.current.photos[0]?.status).toBe('done'));

    const { photoId } = result.current.photos[0]!;
    await act(async () => {
      result.current.remove(photoId);
    });

    expect(result.current.photos).toEqual([]);
  });

  it('does nothing when asked to retry a photo it no longer holds', async () => {
    const api = recordingApi();
    const { result } = await renderAnalysis(api);

    await act(async () => {
      result.current.retry('00000000-0000-4000-8000-0000000000ff');
    });

    expect(api.analyze).not.toHaveBeenCalled();
    expect(result.current.photos).toEqual([]);
  });
});

describe('useAnalyzePhoto with an offline queue', () => {
  const offline = failure({ kind: 'network' });

  it('queues a photo taken offline under its own key and report, and says it is waiting', async () => {
    const api = recordingApi(offline);
    const queuePhoto = jest.fn().mockResolvedValue(undefined);
    const { result, ids } = await renderAnalysis(api, photoIds(), queuePhoto);

    await act(async () => {
      result.current.add(PHOTO);
    });

    await waitFor(() => expect(result.current.photos[0]?.status).toBe('queued'));
    expect(queuePhoto).toHaveBeenCalledWith({
      photoId: ids.first,
      submissionId: SUBMISSION_ID,
      photo: PHOTO,
    });
    expect(result.current.photos[0]?.failure).toBeNull();
  });

  it('falls back to the offline failure when the photo cannot be queued', async () => {
    const api = recordingApi(offline);
    const queuePhoto = jest.fn().mockRejectedValue(new Error('disk full'));
    const { result } = await renderAnalysis(api, photoIds(), queuePhoto);

    await act(async () => {
      result.current.add(PHOTO);
    });

    await waitFor(() => expect(result.current.photos[0]?.status).toBe('failed'));
    expect(result.current.photos[0]?.failure).toBe('offline');
  });

  it('does not queue a photo the server refused', async () => {
    const api = recordingApi(failure({ kind: 'http', status: 413, code: null, requestId: null }));
    const queuePhoto = jest.fn();
    const { result } = await renderAnalysis(api, photoIds(), queuePhoto);

    await act(async () => {
      result.current.add(PHOTO);
    });

    await waitFor(() => expect(result.current.photos[0]?.failure).toBe('too-large'));
    expect(queuePhoto).not.toHaveBeenCalled();
  });

  it('takes a queued photo out of the queue when the picker removes it', async () => {
    const api = recordingApi(offline);
    const unqueuePhoto = jest.fn().mockResolvedValue(undefined);
    const { result, ids } = await renderAnalysis(
      api,
      photoIds(),
      jest.fn().mockResolvedValue(undefined),
      unqueuePhoto,
    );
    await act(async () => {
      result.current.add(PHOTO);
    });
    await waitFor(() => expect(result.current.photos[0]?.status).toBe('queued'));

    await act(async () => {
      result.current.remove(ids.first);
    });

    expect(unqueuePhoto).toHaveBeenCalledWith(ids.first);
    expect(result.current.photos).toEqual([]);
  });
});
