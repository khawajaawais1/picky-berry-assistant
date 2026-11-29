import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import type { AuditEntry, AuditResponse } from '../../api/types';
import { resetAuditTargetFilterMode } from '../../lib/auditTargetFilter';
import { useApi } from '../../lib/useApi';
import { ReportVisibilityHistory } from '../ReportVisibilityHistory';

vi.mock('../../lib/useApi', () => ({ useApi: vi.fn() }));

const reportId = '10000000-0000-4000-8000-000000000001';

const entry: AuditEntry = {
  id: 18,
  actor_id: '00000000-0000-4000-8000-000000000003',
  actor_email: 'admin@picky.fi',
  action: 'report.visibility',
  target_type: 'report',
  target_id: reportId,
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

const history: AuditResponse = {
  entries: [entry],
  page: 1,
  page_size: 50,
  total: 1,
};

function renderDrawer() {
  return render(
    <MemoryRouter>
      <ReportVisibilityHistory reportId={reportId} />
    </MemoryRouter>,
  );
}

describe('ReportVisibilityHistory', () => {
  beforeEach(() => {
    vi.mocked(useApi).mockReset();
    resetAuditTargetFilterMode();
  });

  it('asks the API for the exact target when it can filter', () => {
    vi.mocked(useApi).mockImplementation(() => ({
      data: history,
      error: null,
      loading: false,
      reload: vi.fn(),
    }));

    renderDrawer();

    expect(vi.mocked(useApi)).toHaveBeenCalledWith(
      expect.stringContaining(`target_id=${reportId}`),
    );
    expect(
      screen.getByText('The photo shows the wrong species.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/cannot filter by target/i),
    ).not.toBeInTheDocument();
  });

  it('says the list is filtered in the browser when the API rejects target_id', async () => {
    vi.mocked(useApi).mockImplementation((path) => ({
      data: path?.includes('target_id=') ? null : history,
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

    renderDrawer();

    expect(
      await screen.findByText(/cannot filter by target; showing the newest 50/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText('The photo shows the wrong species.'),
    ).toBeInTheDocument();
  });

  it('never claims there are no changes when the fallback page is empty', async () => {
    vi.mocked(useApi).mockImplementation((path) => ({
      data: path?.includes('target_id=')
        ? null
        : { entries: [], page: 1, page_size: 50, total: 0 },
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

    renderDrawer();

    expect(
      await screen.findByText(
        /No visibility changes for this report in the newest 50 visibility entries/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('No visibility changes recorded for this report yet.'),
    ).not.toBeInTheDocument();
  });
});
