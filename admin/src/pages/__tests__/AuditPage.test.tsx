import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import type { AuditEntry, AuditResponse } from '../../api/types';
import { ToastProvider } from '../../components/ui';
import { resetAuditTargetFilterMode } from '../../lib/auditTargetFilter';
import { useApi } from '../../lib/useApi';
import { AuditPage } from '../AuditPage';

vi.mock('../../lib/useApi', () => ({
  useApi: vi.fn(),
  useDebouncedValue: <T,>(value: T) => value,
}));

const operationsAlert: AuditEntry = {
  id: 17,
  actor_id: null,
  actor_email: null,
  action: 'ops.alert',
  target_type: 'operations',
  target_id: 'coverage',
  detail: {
    kind: 'alert',
    label: 'Score coverage',
    status: 'warn',
    previous_status: 'ok',
    delivery: 'failed',
    response_status: 503,
    error: 'upstream unavailable',
  },
  request_id: 'alert-run-17',
  reason: null,
  before_data: null,
  after_data: null,
  outcome: 'failure',
  ip: null,
  user_agent: null,
  created_at: '2026-11-29T11:55:00.000Z',
};

const reportVisibility: AuditEntry = {
  id: 18,
  actor_id: '00000000-0000-4000-8000-000000000003',
  actor_email: 'admin@picky.fi',
  action: 'report.visibility',
  target_type: 'report',
  target_id: '10000000-0000-4000-8000-000000000001',
  detail: { verdict: 'hide' },
  request_id: 'hide-18',
  reason: 'The photo shows the wrong species.',
  before_data: { flags: [], hidden: false },
  after_data: { flags: ['admin_hidden'], hidden: true },
  outcome: 'success',
  ip: null,
  user_agent: null,
  created_at: '2026-11-29T11:00:00.000Z',
};

const auditResponse: AuditResponse = {
  entries: [reportVisibility, operationsAlert],
  page: 1,
  page_size: 25,
  total: 2,
};

function mockAudit() {
  vi.mocked(useApi).mockImplementation(() => ({
    data: auditResponse,
    error: null,
    loading: false,
    reload: vi.fn(),
  }));
}

function renderPage(initialEntries = ['/audit']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <AuditPage />
      </ToastProvider>
    </MemoryRouter>,
  );
}

function lastPath(): string {
  const paths = vi.mocked(useApi).mock.calls.map(([path]) => path ?? '');
  return paths.at(-1) ?? '';
}

describe('AuditPage operations target filter', () => {
  beforeEach(() => {
    vi.mocked(useApi).mockReset();
    resetAuditTargetFilterMode();
    mockAudit();
  });

  it('offers operations alerts and filters the audit query to that target', async () => {
    const user = userEvent.setup();
    renderPage();

    const target = screen.getByLabelText('Target');
    expect(
      within(target).getByRole('option', { name: 'Operations alerts' }),
    ).toBeInTheDocument();

    await user.selectOptions(target, 'operations');

    expect(lastPath()).toContain('target_type=operations');
    const table = screen.getByRole('region', { name: 'Admin audit entries' });
    expect(within(table).getByText('Ops Alert')).toBeInTheDocument();
    expect(within(table).getByText('Rejected')).toBeInTheDocument();
    expect(within(table).getByText('Operations')).toBeInTheDocument();
    expect(within(table).getByText('coverage')).toBeInTheDocument();
  });

  it('offers reports, links the target back to moderation and shows visibility evidence', async () => {
    const user = userEvent.setup();
    renderPage();

    const target = screen.getByLabelText('Target');
    expect(
      within(target).getByRole('option', { name: 'Reports' }),
    ).toBeInTheDocument();

    await user.selectOptions(target, 'report');
    expect(lastPath()).toContain('target_type=report');

    const table = screen.getByRole('region', { name: 'Admin audit entries' });
    const reportLink = within(table).getByRole('link', { name: 'Report' });
    expect(reportLink).toHaveAttribute(
      'href',
      `/moderation?report_id=${reportVisibility.target_id}`,
    );
    expect(
      within(table).getByText(/no flags.*admin_hidden/),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', {
        name: `Inspect audit entry ${reportVisibility.id}`,
      }),
    );
    expect(screen.getByText('Visibility change')).toBeInTheDocument();
    expect(screen.getAllByText('admin@picky.fi').length).toBeGreaterThan(0);
    expect(
      screen.getAllByText('The photo shows the wrong species.').length,
    ).toBeGreaterThan(0);
    expect(screen.getByText('no flags')).toBeInTheDocument();
    expect(screen.getAllByText('admin_hidden').length).toBeGreaterThan(0);
  });

  it('uses the exact server-side target filter when the API supports it', () => {
    vi.mocked(useApi).mockImplementation((path) => ({
      data: path?.includes('target_id=')
        ? {
            entries: [reportVisibility],
            page: 1,
            page_size: 100,
            total: 1,
          }
        : auditResponse,
      error: null,
      loading: false,
      reload: vi.fn(),
    }));

    renderPage([
      `/audit?target_type=report&target_id=${reportVisibility.target_id}`,
    ]);

    expect(lastPath()).toContain('target_type=report');
    expect(lastPath()).toContain(`target_id=${reportVisibility.target_id}`);
    expect(
      screen.getByText('Filtered to the exact target from the deep link.'),
    ).toBeInTheDocument();
    expect(screen.getByText('admin@picky.fi')).toBeInTheDocument();
    expect(screen.queryByText('coverage')).not.toBeInTheDocument();
  });

  it('falls back to browser filtering, with a caveat, when the API rejects target_id', async () => {
    vi.mocked(useApi).mockImplementation((path) => ({
      data: path?.includes('target_id=') ? null : auditResponse,
      error: path?.includes('target_id=')
        ? new ApiError(
            422,
            'VALIDATION_ERROR',
            'property target_id should not exist',
          )
        : null,
      loading: false,
      reload: vi.fn(),
    }));

    renderPage([
      `/audit?target_type=report&target_id=${reportVisibility.target_id}`,
    ]);

    expect(
      await screen.findByText(/cannot filter by target id/i),
    ).toBeInTheDocument();
    expect(lastPath()).not.toContain('target_id');
    expect(screen.getByText('admin@picky.fi')).toBeInTheDocument();
    expect(
      screen.getByText(/older matching entries may not appear/i),
    ).toBeInTheDocument();
  });

  it('shows a target_id validation error instead of falling back when the property is known', async () => {
    vi.mocked(useApi).mockImplementation((path) => ({
      data: path?.includes('target_id=') ? null : auditResponse,
      error: path?.includes('target_id=')
        ? new ApiError(422, 'VALIDATION_ERROR', 'target_id must be a UUID')
        : null,
      loading: false,
      reload: vi.fn(),
    }));

    renderPage([
      `/audit?target_type=report&target_id=${reportVisibility.target_id}`,
    ]);

    expect(
      await screen.findByText('target_id must be a UUID'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/cannot filter by target id/i),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/older matching entries may not appear/i),
    ).not.toBeInTheDocument();
    expect(lastPath()).toContain(`target_id=${reportVisibility.target_id}`);
  });
});
