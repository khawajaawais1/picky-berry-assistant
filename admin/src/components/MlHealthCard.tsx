import { useState } from 'react';

import { api, ApiError } from '../api/client';
import { parseMlHealth, type MlHealth } from '../lib/mlHealth';

export type MlHealthCardProps = {
  check?: () => Promise<unknown>;
  onCheck?: () => Promise<unknown>;
  load?: () => Promise<unknown>;
  fetchHealth?: () => Promise<unknown>;
};

export function MlHealthCard(props: MlHealthCardProps = {}) {
  const [loading, setLoading] = useState(false);
  const [health, setHealth] = useState<MlHealth | null>(null);
  const [error, setError] = useState<ApiError | Error | null>(null);

  const resolveCheck = (): (() => Promise<unknown>) => {
    return (
      props.check ??
      props.onCheck ??
      props.load ??
      props.fetchHealth ??
      (() => api<unknown>('/admin/ml/health'))
    );
  };

  const runCheck = async () => {
    setLoading(true);
    setError(null);
    setHealth(null);
    try {
      const body = await resolveCheck()();
      const parsed = parseMlHealth(body);
      if (!parsed) {
        setError(new Error('The ML service answer could not be read.'));
        return;
      }
      setHealth(parsed);
    } catch (cause) {
      setError(cause instanceof Error ? cause : new Error('Request failed.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="card" aria-label="ML service health">
      <div className="card-head">
        <h3>ML service</h3>
        <button
          type="button"
          className="button button-ghost"
          onClick={() => void runCheck()}
          disabled={loading}
        >
          Check ML service
        </button>
      </div>

      {loading ? (
        <p className="muted small">
          waking the service, this can take a minute
        </p>
      ) : null}

      {health ? (
        <ul className="ml-health-models">
          <li>detector: {health.models.detector}</li>
          <li>zone_grid: {health.models.zone_grid}</li>
          <li>yield: {health.models.yield}</li>
          <li>score_rules: {health.models.score_rules}</li>
        </ul>
      ) : null}

      {error ? (
        <p role="alert">
          The ML service is unavailable
          {error instanceof ApiError && error.requestId
            ? ` (request ${error.requestId})`
            : ''}
        </p>
      ) : null}
    </section>
  );
}

export default MlHealthCard;
