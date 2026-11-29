import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client';
import type { Report, ReportsResponse, Species } from '../../api/types';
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

function mockReportList(item: Report = report) {
  const response: ReportsResponse = {
    reports: [item],
    page: 1,
    page_size: 25,
    total: 1,
  };
  vi.mocked(useApi).mockImplementation((path) => {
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

function renderPage() {
  return render(
    <MemoryRouter>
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

    expect(api).toHaveBeenCalledWith(
      `/admin/reports/${report.id}/verdict`,
      {
        method: 'POST',
        body: {
          verdict: 'restore',
          reason: 'Reviewed the photo and notes.',
        },
      },
    );
    expect(
      await screen.findByText('Report restored to public reads and scoring.'),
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
});