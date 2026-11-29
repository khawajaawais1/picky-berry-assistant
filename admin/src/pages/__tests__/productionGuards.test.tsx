import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  JobsResponse,
  ZoneDetail,
} from '../../api/types';
import { ToastProvider } from '../../components/ui';
import { useApi } from '../../lib/useApi';
import { AnalyticsPage } from '../AnalyticsPage';
import { FeatureLabPage } from '../FeatureLabPage';
import { JobsPage } from '../JobsPage';
import { ZoneDetailPage } from '../ZoneDetailPage';

vi.mock('../../lib/environment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/environment')>();
  return { ...actual, CONSOLE_ENVIRONMENT: 'production' as const };
});

vi.mock('../../lib/useApi', () => ({
  useApi: vi.fn(),
  useDebouncedValue: <T,>(value: T) => value,
}));

vi.mock('../../lib/usePolling', () => ({
  usePolling: () => undefined,
}));

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    session: {
      access_token: 'access-token',
      refresh_token: 'refresh-token',
      expires_at: Date.now() + 60_000,
      user: {
        id: '00000000-0000-4000-8000-000000000003',
        email: 'admin@picky.fi',
        nickname: null,
        role: 'admin',
      },
    },
  }),
}));

const failedJob: JobsResponse['jobs'][number] = {
  id: 7,
  type: 'recompute_zone_score',
  payload: { zone_id: '00000000-0000-4000-8000-000000000002' },
  dedupe_key: null,
  status: 'failed',
  attempts: 2,
  run_at: '2026-11-29T11:55:00.000Z',
  locked_at: null,
  worker_id: null,
  heartbeat_at: null,
  lease_expires_at: null,
  recovered_at: null,
  recovery_count: 0,
  lease_expired: false,
  heartbeat_age_seconds: null,
  stuck: false,
  stuck_for_seconds: null,
  finished_at: '2026-11-29T11:56:00.000Z',
  last_error: 'fixture failure',
  created_at: '2026-11-29T11:54:00.000Z',
};

const jobs: JobsResponse = {
  jobs: [failedJob],
  page: 1,
  page_size: 25,
  total: 1,
  counts: { queued: 0, running: 0, done: 0, failed: 1 },
  stuck_count: 0,
};

const zone: ZoneDetail = {
  id: '00000000-0000-4000-8000-000000000002',
  h3: '8811964d9dfffff',
  h3_parent6: null,
  name: 'Laajavuori',
  forest_type: 'heath',
  fertility_class: 'mesic',
  area_km2: 1.2,
  source_version: 'test',
  built_at: '2026-11-29T10:00:00.000Z',
  centroid: { lat: 62.24, lng: 25.75 },
  scores: [
    {
      species: 'bilberry',
      score: 72,
      confidence: 'high',
      ripeness: 'ripe',
      s_reports: 70,
      s_model: 73,
      n_eff: 4.2,
      band_width: 8,
      explanation: {},
      computed_at: '2026-11-29T10:00:00.000Z',
    },
  ],
  species_fit: [],
  reports: [],
  visits: [],
  jobs: [],
};

function apiState<T>(data: T | null) {
  return {
    data,
    error: null,
    loading: false,
    reload: vi.fn(),
  };
}

function renderWithToast(ui: React.ReactNode, initialEntries = ['/']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  );
}

describe('production confirmation at page level', () => {
  beforeEach(() => {
    vi.mocked(useApi).mockReset();
  });

  it('opens the typed confirmation for a queue job retry', async () => {
    const user = userEvent.setup();
    vi.mocked(useApi).mockReturnValue(apiState(jobs));

    renderWithToast(<JobsPage />);
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(screen.getByText(/production target/i)).toBeInTheDocument();
    expect(
      screen.getByLabelText(/type production to confirm/i),
    ).toBeInTheDocument();
  });

  it('opens the typed confirmation for a zone recompute', async () => {
    const user = userEvent.setup();
    vi.mocked(useApi).mockImplementation((path) => {
      if (path === `/admin/zones/${zone.id}`) return apiState(zone);
      return apiState(null);
    });

    renderWithToast(
      <Routes>
        <Route path="/zones/:id" element={<ZoneDetailPage />} />
      </Routes>,
      [`/zones/${zone.id}`],
    );
    await user.click(
      screen.getByRole('button', { name: 'Recompute zone' }),
    );

    expect(screen.getByText(/production target/i)).toBeInTheDocument();
    expect(
      screen.getByLabelText(/type production to confirm/i),
    ).toBeInTheDocument();
  });

  it('opens the typed confirmation for an analytics refresh', async () => {
    const user = userEvent.setup();
    vi.mocked(useApi).mockReturnValue(apiState(null));

    renderWithToast(<AnalyticsPage />);
    await user.click(
      screen.getByRole('button', { name: 'Refresh analytics' }),
    );

    expect(screen.getByText(/production target/i)).toBeInTheDocument();
    expect(
      screen.getByLabelText(/type production to confirm/i),
    ).toBeInTheDocument();
  });

  it('opens the typed confirmation for the Feature Lab retry shortcut', async () => {
    const user = userEvent.setup();

    renderWithToast(<FeatureLabPage />);
    await user.type(screen.getByLabelText('Job id'), '7');
    await user.click(
      screen.getByRole('button', { name: 'Retry that job' }),
    );

    expect(screen.getByText(/production target/i)).toBeInTheDocument();
    expect(
      screen.getByLabelText(/type production to confirm/i),
    ).toBeInTheDocument();
  });
});
