import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client';
import type { UserDetail } from '../../api/types';
import { ToastProvider } from '../../components/ui';
import { useApi } from '../../lib/useApi';
import { UserDetailPage } from '../UserDetailPage';

vi.mock('../../lib/useApi', () => ({
  useApi: vi.fn(),
  useDebouncedValue: <T,>(value: T) => value,
}));

vi.mock('../../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/client')>();
  return { ...actual, api: vi.fn() };
});

const ID = '00000000-0000-4000-8000-0000000000b1';

const account: UserDetail = {
  id: ID,
  email: 'picker@example.com',
  nickname: 'Aino',
  role: 'picker',
  lang: 'fi',
  privacy_level: 'private',
  email_verified_at: null,
  created_at: '2026-10-01T10:00:00.000Z',
  trust: 0.4,
  reports_total: 3,
  visits_total: 2,
  last_sign_in: null,
  background_location: false,
  alert_radius_km: 10,
  species_interest: [],
  sessions: [],
  reports: [],
  visits: [],
  audit: [],
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[`/users/${ID}`]}>
      <ToastProvider>
        <Routes>
          <Route path="/users/:id" element={<UserDetailPage />} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('UserDetailPage trust editor', () => {
  beforeEach(() => {
    vi.mocked(api).mockReset();
    vi.mocked(useApi).mockReturnValue({
      data: account,
      error: null,
      loading: false,
      reload: vi.fn(),
    });
  });

  it('sets trust to a value from 0 to 1 with a reason of at least 10 characters', async () => {
    const user = userEvent.setup();
    vi.mocked(api).mockResolvedValue({
      id: ID,
      trust: 0.7,
      previous_trust: 0.4,
      recompute_jobs: 2,
    });
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Set trust' }));
    const confirm = screen
      .getAllByRole('button', { name: 'Set trust' })
      .at(-1)!;
    const value = screen.getByLabelText('New trust (0 to 1)');
    expect(value).toHaveValue(0.4);

    await user.clear(value);
    await user.type(value, '1.5');
    await user.type(
      screen.getByLabelText(/why is this trust changing/i),
      'Restored after a manual review.',
    );
    expect(confirm).toBeDisabled();

    await user.clear(value);
    await user.type(value, '0.7');
    expect(confirm).toBeEnabled();
    await user.click(confirm);

    expect(api).toHaveBeenCalledWith(`/admin/users/${ID}/trust`, {
      method: 'PATCH',
      body: { trust: 0.7, reason: 'Restored after a manual review.' },
      confirmation: '',
    });
    expect(
      await screen.findByText(/trust set to 0\.70 · 2 zone scores/i),
    ).toBeInTheDocument();
  });

  it('no longer says trust is read-only', () => {
    renderPage();

    expect(screen.queryByText(/read-only until 6\.5/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/does not expose a trust editor/i),
    ).not.toBeInTheDocument();
  });
});
