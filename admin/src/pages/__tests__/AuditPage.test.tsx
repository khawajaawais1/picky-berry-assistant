import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditEntry, AuditResponse } from '../../api/types';
import { ToastProvider } from '../../components/ui';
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

const auditResponse: AuditResponse = {
  entries: [operationsAlert],
  page: 1,
  page_size: 25,
  total: 1,
};

function mockAudit() {
  vi.mocked(useApi).mockImplementation(() => ({
    data: auditResponse,
    error: null,
    loading: false,
    reload: vi.fn(),
  }));
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/audit']}>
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
});
