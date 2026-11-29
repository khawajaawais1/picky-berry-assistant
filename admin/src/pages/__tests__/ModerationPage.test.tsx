import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client';
import type {
  AuditEntry,
  AuditResponse,
  Report,
  ReportsResponse,
  Species,
} from '../../api/types';
import { ToastProvider } from '../../components/ui';
import { useApi } from '../../lib/useApi';
import { ModerationPage } from '../ModerationPage';

vi.mock('../../lib/useApi', () => ({
  useApi: vi.fn(),
  useDebouncedValue: <T,>(value: T) => value,
}));

vi.mock('../../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/client')>();
  return { ...actual, api: vi.fn() };
});

const report: Report = {
  id: '00000000-0000-4000-8000-000000000001',
  zone_id: '00000000-0000-4000-8000-000000000002',
  zone_name: 'Laajavuori',
  zone_h3: '8811964d9dfffff',
  species: 'bilberry',
  rating: 5,
  user_id: null,
  user_email: null,
  user_nickname: null,
  user_deleted: false,
  trust: 0.5,
  flags: ['admin_hidden'],
  hidden: true,
  admin_hidden: true,
  created_at: '2026-11-29T10:00:00.000Z',
};

const visibilityAudit: AuditEntry = {
  id: 31,
  actor_id: '00000000-0000-4000-8000-000000000003',
  actor_email: 'admin@picky.fi',
  action: 'report.visibility',
  target_type: 'report',
  target_id: report.id,
  detail: { verdict: 'hide' },
  request_id: 'hide-1',
  reason: 'The photo shows the wrong species.',
  before_data: { flags: [], hidden: false },
  after_data: { flags: ['admin_hidden'], hidden: true },
  outcome: 'success',
  ip: null,
  user_agent: null,
  created_at: '2026-11-29T11:00:00.000Z',
};

function mockReportList(item: Report = report) {
  const response: ReportsResponse = {
    reports: [item],
    page: 1,
    page_size: 25,
    total: 1,
  };
  const history: AuditResponse = {
    entries: [visibilityAudit],
    page: 1,
    page_size: 50,
    total: 1,
  };
  vi.mocked(useApi).mockImplementation((path) => {
    if (path?.startsWith('/admin/audit')) {
      return {
        data: history,
        error: null,
        loading: false,
        reload: vi.fn(),
      };
    }
    if (path?.startsWith('/admin/reports')) {
      return {
        data: response,
        error: null,
        loading: false,
        reload: vi.fn(),
      };
    }
    return {
      data: { species: [] as Species[] },
      error: null,
      loading: false,
      reload: vi.fn(),
    };
  });
}

function renderPage(initialEntries = ['/moderation']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <ModerationPage />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('ModerationPage report visibility', () => {
  beforeEach(() => {
    vi.mocked(api).mockReset();
    mockReportList();
  });

  it('shows an admin-hidden report and restores it with a reasoned audit action', async () => {
    const user = userEvent.setup();
    vi.mocked(api).mockResolvedValue({
      hidden: false,
      admin_hidden: false,
      job_id: 12,
    });
    renderPage();

    expect(screen.getByText('Admin hidden')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /open report/i }));
    await user.click(screen.getByRole('button', { name: 'Restore report' }));

    const reason = screen.getByLabelText(/why is this report safe to restore/i);
    await user.type(reason, '  Reviewed the photo and notes.  ');
    const confirm = screen
      .getAllByRole('button', { name: 'Restore report' })
      .at(-1);
    expect(confirm).toBeEnabled();
    if (confirm) await user.click(confirm);

    expect(api).toHaveBeenCalledWith(`/admin/reports/${report.id}/verdict`, {
      method: 'POST',
      body: {
        verdict: 'restore',
        reason: 'Reviewed the photo and notes.',
      },
      confirmation: '',
    });
    expect(
      await screen.findByText('Report restored to public reads and scoring.'),
    ).toBeInTheDocument();
  });

  it('shows actor, reason and before/after flags in the report history', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /open report/i }));

    expect(screen.getByText('Visibility history')).toBeInTheDocument();
    expect(screen.getByText('admin@picky.fi')).toBeInTheDocument();
    expect(
      screen.getByText('The photo shows the wrong species.'),
    ).toBeInTheDocument();
    expect(screen.getByText('no flags')).toBeInTheDocument();
    expect(screen.getAllByText('admin_hidden').length).toBeGreaterThan(0);
    expect(screen.getByText('Before')).toBeInTheDocument();
    expect(screen.getByText('After')).toBeInTheDocument();
  });

  it('opens a linked report from an audit deep link', async () => {
    renderPage([`/moderation?report_id=${report.id}`]);

    await waitFor(() => {
      expect(vi.mocked(useApi)).toHaveBeenCalledWith(
        expect.stringContaining(`report_id=${report.id}`),
      );
    });
    expect(
      await screen.findByRole('dialog', { name: 'Report detail' }),
    ).toBeInTheDocument();
  });

  it('filters the queue by visibility', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.selectOptions(screen.getByLabelText('Visibility'), 'hidden');

    await waitFor(() => {
      expect(vi.mocked(useApi)).toHaveBeenCalledWith(
        expect.stringContaining('visibility=hidden'),
      );
    });
  });

  it('confirms a report, moving the reporter’s trust, with a reason of at least 10 characters', async () => {
    const user = userEvent.setup();
    mockReportList({
      ...report,
      user_id: '00000000-0000-4000-8000-0000000000b1',
      user_email: 'picker@example.com',
      flags: [],
      hidden: false,
      admin_hidden: false,
    });
    vi.mocked(api).mockResolvedValue({
      hidden: false,
      admin_hidden: false,
      job_id: 4,
      verdict: 'confirm',
      trust_before: 0.5,
      trust_after: 0.55,
    });
    renderPage();

    await user.click(screen.getByRole('button', { name: /open report/i }));
    await user.click(screen.getByRole('button', { name: 'Confirm report' }));

    const reason = screen.getByLabelText(/why is this report accurate/i);
    await user.type(reason, 'too short');
    const confirm = screen
      .getAllByRole('button', { name: 'Confirm report' })
      .at(-1)!;
    expect(confirm).toBeDisabled();
    await user.type(reason, ' — now it is long enough');
    await user.click(confirm);

    expect(api).toHaveBeenCalledWith(`/admin/reports/${report.id}/verdict`, {
      method: 'POST',
      body: {
        verdict: 'confirm',
        reason: 'too short — now it is long enough',
      },
      confirmation: '',
    });
    expect(
      await screen.findByText(/reporter trust is now 0\.55/i),
    ).toBeInTheDocument();
  });

  it('rejects a report by hiding it and lowering trust, behind the production confirmation', async () => {
    const user = userEvent.setup();
    mockReportList({
      ...report,
      user_id: '00000000-0000-4000-8000-0000000000b1',
      user_email: 'picker@example.com',
      flags: [],
      hidden: false,
      admin_hidden: false,
    });
    renderPage();

    await user.click(screen.getByRole('button', { name: /open report/i }));
    await user.click(screen.getByRole('button', { name: 'Reject report' }));

    expect(
      screen.getByText(
        /hide the report and lower the reporter’s trust by 0\.10/i,
      ),
    ).toBeInTheDocument();
  });

  it('offers no trust verdict when the reporter was anonymised', async () => {
    const user = userEvent.setup();
    mockReportList({
      ...report,
      user_id: null,
      flags: [],
      hidden: false,
      admin_hidden: false,
    });
    renderPage();

    await user.click(screen.getByRole('button', { name: /open report/i }));

    expect(
      screen.queryByRole('button', { name: 'Confirm report' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Reject report' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Hide report' }),
    ).toBeInTheDocument();
  });
});
