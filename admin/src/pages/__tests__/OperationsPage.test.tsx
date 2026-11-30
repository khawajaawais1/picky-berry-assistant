import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import type {
  JobsResponse,
  OperationsAlertsResponse,
  OperationsHealth,
  Overview,
} from '../../api/types';
import { ToastProvider } from '../../components/ui';
import { useApi } from '../../lib/useApi';
import { OperationsPage } from '../OperationsPage';

vi.mock('../../lib/useApi', () => ({
  useApi: vi.fn(),
  useDebouncedValue: <T,>(value: T) => value,
}));

const overview: Overview = {
  generated_at: '2026-11-29T12:00:00.000Z',
  zones: {
    total: 100,
    scored: 98,
    score_rows: 392,
    coverage_pct: 98,
    latest_score_at: '2026-11-29T10:00:00.000Z',
    stale_scores: 0,
  },
  users: {
    total: 40,
    pickers: 38,
    admins: 2,
    buyers: 0,
    new_last_7d: 3,
  },
  reports: { total: 120, last_24h: 4, last_7d: 30 },
  visits: { total: 88, accepted: 84, rejected: 4, last_24h: 3, last_7d: 20 },
  jobs: {
    queued: 1,
    running: 0,
    done: 310,
    failed: 2,
    done_7d: 40,
    failed_7d: 2,
    oldest_queued_at: '2026-11-29T11:50:00.000Z',
    overdue: 0,
    stuck: 0,
    expired_leases: 0,
  },
  species: [],
  recent_activity: [],
};

const health: OperationsHealth = {
  generated_at: '2026-11-29T12:00:00.000Z',
  status: 'warn',
  checks: [
    {
      id: 'queue-leases',
      label: 'Queue leases',
      status: 'warn',
      value: '1 stuck',
      threshold: '0 expired leases',
      detail: 'One running job has no recent heartbeat.',
      owner: 'Scoring worker',
      runbook: 'Check the worker process.',
      checked_at: '2026-11-29T12:00:00.000Z',
    },
  ],
  unavailable: [],
};

const running: JobsResponse = {
  jobs: [],
  page: 1,
  page_size: 100,
  total: 0,
  counts: { queued: 1, running: 0, done: 310, failed: 2 },
  stuck_count: 0,
};

const alerts: OperationsAlertsResponse = {
  alerts: [
    {
      id: 19,
      action: 'ops.alert.recovery',
      kind: 'recovery',
      transition: 'recovery',
      check_id: 'coverage',
      label: 'Score coverage',
      status: 'ok',
      previous_status: 'fail',
      delivery: 'delivered',
      response_status: 204,
      error: null,
      request_id: 'run-19',
      created_at: '2026-11-29T11:57:00.000Z',
    },
    {
      id: 18,
      action: 'ops.alert',
      kind: 'alert',
      transition: 'escalation',
      check_id: 'queue-age',
      label: 'Queue age',
      status: 'fail',
      previous_status: 'warn',
      delivery: 'failed',
      response_status: 503,
      error: 'upstream unavailable',
      request_id: 'run-18',
      created_at: '2026-11-29T11:56:00.000Z',
    },
    {
      id: 17,
      action: 'ops.alert',
      kind: 'alert',
      transition: 'initial',
      check_id: 'freshness',
      label: 'Score freshness',
      status: 'warn',
      previous_status: 'ok',
      delivery: 'delivered',
      response_status: 204,
      error: null,
      request_id: 'run-17',
      created_at: '2026-11-29T11:55:00.000Z',
    },
  ],
};

function state<T>(data: T, error: ApiError | null = null) {
  return {
    data,
    error,
    loading: false,
    reload: vi.fn(),
  };
}

function mockPage(
  alertResponse: OperationsAlertsResponse = alerts,
  alertError: ApiError | null = null,
) {
  vi.mocked(useApi).mockImplementation((path) => {
    if (path === '/admin/overview') return state(overview);
    if (path === '/admin/operations/health') return state(health);
    if (path === '/admin/operations/alerts?limit=10') {
      return state(alertResponse, alertError);
    }
    if (path?.startsWith('/admin/jobs')) return state(running);
    return state(null);
  });
}

function renderPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <OperationsPage />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('OperationsPage alert deliveries', () => {
  beforeEach(() => {
    vi.mocked(useApi).mockReset();
    mockPage();
  });

  it('shows recent alert transitions, delivery outcomes and timestamps', () => {
    renderPage();

    expect(screen.getByText('Recent alert deliveries')).toBeInTheDocument();
    expect(screen.getByText('Score coverage')).toBeInTheDocument();
    expect(screen.getByText('Queue age')).toBeInTheDocument();
    expect(screen.getByText('Recovered')).toBeInTheDocument();
    expect(screen.getByText('Escalated')).toBeInTheDocument();
    expect(screen.getByText('Initial alert')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByText('HTTP 503')).toBeInTheDocument();
    expect(screen.getByText('upstream unavailable')).toBeInTheDocument();
    expect(screen.getAllByText('Delivered')).toHaveLength(2);
    expect(screen.getByTitle('2026-11-29T11:56:00.000Z')).toBeInTheDocument();

    const rows = screen.getAllByRole('row');
    const newest = within(rows[1]);
    expect(newest.getByText('Score coverage')).toBeInTheDocument();
    expect(newest.getByText('Recovered')).toBeInTheDocument();
    const older = within(rows[2]);
    expect(older.getByText('Queue age')).toBeInTheDocument();
    expect(older.getByText('Escalated')).toBeInTheDocument();
  });

  it('shows a clean empty state when nothing has alerted yet', () => {
    mockPage({ alerts: [] });
    renderPage();

    expect(screen.getByText('No alert deliveries yet')).toBeInTheDocument();
    expect(screen.getByText('Queue leases')).toBeInTheDocument();
  });

  it('keeps the rest of the operations view working when alert history fails', () => {
    mockPage(
      { alerts: [] },
      new ApiError(500, 'INTERNAL', 'Alert history is unavailable.'),
    );
    renderPage();

    expect(
      screen.getByText('Alert history is unavailable.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Queue leases')).toBeInTheDocument();
    expect(screen.getByText('Health checks')).toBeInTheDocument();
  });

  it('keeps health checks and the runbook when the overview fails', () => {
    vi.mocked(useApi).mockImplementation((path) => {
      if (path === '/admin/overview') {
        return {
          data: null,
          error: new ApiError(500, 'INTERNAL', 'The pipeline overview is unavailable.'),
          loading: false,
          reload: vi.fn(),
        };
      }
      if (path === '/admin/operations/health') return state(health);
      if (path === '/admin/operations/alerts?limit=10') return state(alerts);
      if (path?.startsWith('/admin/jobs')) return state(running);
      return state(null);
    });
    renderPage();

    expect(
      screen.getByText('The pipeline overview is unavailable.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Health checks')).toBeInTheDocument();
    expect(screen.getByText('Operator runbook')).toBeInTheDocument();
    expect(screen.getByText('Score coverage')).toBeInTheDocument();
  });
});
