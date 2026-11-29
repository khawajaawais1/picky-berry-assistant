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
});
