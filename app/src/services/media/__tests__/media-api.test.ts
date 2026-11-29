import { createMediaApi, parsePhotoAnalysis } from '../media-api';

function okResponse(body: unknown, status = 201) {
  return { ok: true, status, json: async () => body };
}

describe('parsePhotoAnalysis', () => {
  it('reads a photo analysis', () => {
    const body = {
      photo_id: 'p1',
      submission_id: 's1',
      counts: { bilberry: 3 },
      total: 3,
      model_version: 'v1',
    };
    expect(parsePhotoAnalysis(body)).toEqual({
      photoId: 'p1',
      submissionId: 's1',
      counts: { bilberry: 3 },
      total: 3,
      modelVersion: 'v1',
    });
  });

  it('returns null for an unreadable body', () => {
    expect(parsePhotoAnalysis(null)).toBeNull();
    expect(parsePhotoAnalysis({})).toBeNull();
  });
});

describe('createMediaApi', () => {
  const tokens = { accessToken: async () => 'token', refresh: async () => 'token' };

  it('analyzes a photo with idempotency key and submission id', async () => {
    const fetchImpl = jest.fn(async () =>
      okResponse({
        photo_id: 'p1',
        submission_id: 's1',
        counts: { bilberry: 3 },
        total: 3,
        model_version: 'v1',
      }),
    );
    const api = createMediaApi({ baseUrl: 'http://api.test', tokens, fetchImpl });
    const form = new FormData();
    const result = await api.analyze({
      photoId: '00000000-0000-4000-8000-000000000001',
      submissionId: '00000000-0000-4000-8000-000000000002',
      form,
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.total).toBe(3);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, any];
    expect(url).toContain('/api/v1/media/analyze');
    expect(url).toContain('submission_id=00000000-0000-4000-8000-000000000002');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer token');
    expect(init.headers['Idempotency-Key']).toBe('00000000-0000-4000-8000-000000000001');
    expect(init.body).toBe(form);
  });

  it('maps 413 to unavailable', async () => {
    const fetchImpl = jest.fn(async () => ({ ok: false, status: 413, json: async () => ({}) }));
    const api = createMediaApi({ baseUrl: 'http://api.test', tokens, fetchImpl });
    const form = new FormData();
    const result = await api.analyze({
      photoId: '00000000-0000-4000-8000-000000000001',
      submissionId: '00000000-0000-4000-8000-000000000002',
      form,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('http');
  });

  it('maps a network failure', async () => {
    const fetchImpl = jest.fn(async () => {
      throw new Error('boom');
    });
    const api = createMediaApi({
      baseUrl: 'http://api.test',
      tokens: { accessToken: async () => 'token', refresh: async () => 'token' },
      fetchImpl: fetchImpl as unknown as any,
    });
    const form = new FormData();
    const result = await api.analyze({
      photoId: '00000000-0000-4000-8000-000000000001',
      submissionId: '00000000-0000-4000-8000-000000000002',
      form,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('network');
  });

  it('maps an http refusal with its code', async () => {
    const fetchImpl = jest.fn(async () => ({
      ok: false,
      status: 409,
      json: async () => ({ error: { code: 'SUBMISSION_CONFLICT' }, request_id: 'r1' }),
    }));
    const api = createMediaApi({
      baseUrl: 'http://api.test',
      tokens: { accessToken: async () => 'token', refresh: async () => 'token' },
      fetchImpl: fetchImpl as unknown as any,
    });
    const form = new FormData();
    const result = await api.analyze({
      photoId: '00000000-0000-4000-8000-000000000001',
      submissionId: '00000000-0000-4000-8000-000000000002',
      form,
    });
    expect(result.ok).toBe(false);
    if (!result.ok && result.error.kind === 'http') {
      expect(result.error.code).toBe('SUBMISSION_CONFLICT');
      expect(result.error.requestId).toBe('r1');
    }
  });

  it('maps an unreadable success body', async () => {
    const fetchImpl = jest.fn(async () => ({
      ok: true,
      status: 201,
      json: async () => {
        throw new Error('bad');
      },
    }));
    const api = createMediaApi({
      baseUrl: 'http://api.test',
      tokens: { accessToken: async () => 'token', refresh: async () => 'token' },
      fetchImpl: fetchImpl as unknown as any,
    });
    const form = new FormData();
    const result = await api.analyze({
      photoId: '00000000-0000-4000-8000-000000000001',
      submissionId: '00000000-0000-4000-8000-000000000002',
      form,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('invalid-response');
  });

  it('returns unauthenticated without a token', async () => {
    const fetchImpl = jest.fn();
    const api = createMediaApi({
      baseUrl: 'http://api.test',
      tokens: { accessToken: async () => null, refresh: async () => null },
      fetchImpl,
    });
    const form = new FormData();
    const result = await api.analyze({
      photoId: '00000000-0000-4000-8000-000000000001',
      submissionId: '00000000-0000-4000-8000-000000000002',
      form,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('unauthenticated');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  const IDS = {
    photoId: '00000000-0000-4000-8000-000000000001',
    submissionId: '00000000-0000-4000-8000-000000000002',
  };
  const ANALYSIS = {
    photo_id: IDS.photoId,
    submission_id: IDS.submissionId,
    counts: { bilberry: 3 },
    total: 3,
    model_version: 'v1',
  };
  const unauthorized = { ok: false, status: 401, json: async () => ({}) };

  it('refreshes the session once after a 401 and retries with the new token', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(unauthorized)
      .mockResolvedValueOnce(okResponse(ANALYSIS));
    const refresh = jest.fn(async () => 'fresh');
    const api = createMediaApi({
      baseUrl: 'http://api.test',
      tokens: { accessToken: async () => 'stale', refresh },
      fetchImpl,
    });

    const result = await api.analyze({ ...IDS, form: new FormData() });

    expect(result.ok).toBe(true);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const [, retry] = fetchImpl.mock.calls[1] as [string, { headers: Record<string, string> }];
    expect(retry.headers.Authorization).toBe('Bearer fresh');
    // The retry is the same upload: same idempotency key, so the server cannot count it twice.
    expect(retry.headers['Idempotency-Key']).toBe(IDS.photoId);
  });

  it('is unauthenticated when the refresh cannot renew the session', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(unauthorized);
    const api = createMediaApi({
      baseUrl: 'http://api.test',
      tokens: { accessToken: async () => 'stale', refresh: async () => null },
      fetchImpl,
    });

    const result = await api.analyze({ ...IDS, form: new FormData() });

    expect(result).toEqual({ ok: false, error: { kind: 'unauthenticated' } });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('is unauthenticated when the retry is refused too, without a second refresh', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(unauthorized);
    const refresh = jest.fn(async () => 'fresh');
    const api = createMediaApi({
      baseUrl: 'http://api.test',
      tokens: { accessToken: async () => 'stale', refresh },
      fetchImpl,
    });

    const result = await api.analyze({ ...IDS, form: new FormData() });

    expect(result).toEqual({ ok: false, error: { kind: 'unauthenticated' } });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
