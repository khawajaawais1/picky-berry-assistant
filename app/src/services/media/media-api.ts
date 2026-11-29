import type { ApiResult } from '@/services/api';

export type PhotoAnalysis = {
  photoId: string;
  submissionId: string;
  counts: Record<string, number>;
  total: number;
  modelVersion: string;
};

export type AnalyzePhotoInput = {
  photoId: string;
  submissionId: string;
  form: FormData;
};

export type MediaApi = {
  analyze(input: AnalyzePhotoInput): Promise<ApiResult<PhotoAnalysis>>;
};

export type TokenProvider = {
  accessToken(): Promise<string | null>;
  refresh(): Promise<string | null>;
};

export type MediaFetch = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: unknown },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

export type MediaApiOptions = {
  baseUrl: string;
  tokens: TokenProvider;
  fetchImpl?: MediaFetch;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parsePhotoAnalysis(body: unknown): PhotoAnalysis | null {
  if (!isRecord(body)) return null;
  const photoId = typeof body.photo_id === 'string' ? body.photo_id : null;
  const submissionId = typeof body.submission_id === 'string' ? body.submission_id : null;
  const total = typeof body.total === 'number' && Number.isFinite(body.total) ? body.total : null;
  const modelVersion = typeof body.model_version === 'string' ? body.model_version : null;
  if (!photoId || !submissionId || total === null || !modelVersion) return null;
  if (!isRecord(body.counts)) return null;
  const counts: Record<string, number> = {};
  for (const [key, value] of Object.entries(body.counts)) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    counts[key] = value;
  }
  return { photoId, submissionId, counts, total, modelVersion };
}

export function createMediaApi({ baseUrl, tokens, fetchImpl }: MediaApiOptions): MediaApi {
  const fetcher: MediaFetch = fetchImpl ?? (fetch as unknown as MediaFetch);
  const root = `${baseUrl.replace(/\/+$/, '')}/api/v1`;

  return {
    async analyze(input: AnalyzePhotoInput): Promise<ApiResult<PhotoAnalysis>> {
      if (!UUID.test(input.photoId) || !UUID.test(input.submissionId)) {
        throw new RangeError('an idempotency key is a UUID');
      }

      const token = await tokens.accessToken();
      if (token === null) return { ok: false, error: { kind: 'unauthenticated' } };

      const url = `${root}/media/analyze?submission_id=${encodeURIComponent(input.submissionId)}`;
      const post = (bearer: string) =>
        fetcher(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${bearer}`,
            // The same key on a retry, so the server answers with the saved analysis.
            'Idempotency-Key': input.photoId,
            Accept: 'application/json',
          },
          body: input.form,
        });

      let response: { ok: boolean; status: number; json: () => Promise<unknown> };
      try {
        response = await post(token);
        // As the API client does: one refresh and one retry after a 401, never a loop.
        if (response.status === 401) {
          const renewed = await tokens.refresh();
          if (renewed === null) return { ok: false, error: { kind: 'unauthenticated' } };
          response = await post(renewed);
          if (response.status === 401) return { ok: false, error: { kind: 'unauthenticated' } };
        }
      } catch {
        return { ok: false, error: { kind: 'network' } };
      }

      if (!response.ok) {
        let code: string | null = null;
        let requestId: string | null = null;
        try {
          const body = await response.json();
          if (isRecord(body)) {
            if (isRecord(body.error) && typeof body.error.code === 'string') code = body.error.code;
            if (typeof body.request_id === 'string') requestId = body.request_id;
          }
        } catch {
          // ignore
        }
        return { ok: false, error: { kind: 'http', status: response.status, code, requestId } };
      }

      let body: unknown = null;
      try {
        body = await response.json();
      } catch {
        return { ok: false, error: { kind: 'invalid-response', status: response.status } };
      }

      const data = parsePhotoAnalysis(body);
      if (data === null) {
        return { ok: false, error: { kind: 'invalid-response', status: response.status } };
      }
      return { ok: true, status: response.status, data };
    },
  };
}
