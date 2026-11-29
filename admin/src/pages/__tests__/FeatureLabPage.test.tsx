import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRaw } from '../../api/client';
import { ToastProvider } from '../../components/ui';
import { FeatureLabPage } from '../FeatureLabPage';

vi.mock('../../lib/environment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/environment')>();
  return { ...actual, CONSOLE_ENVIRONMENT: 'production' as const };
});

vi.mock('../../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/client')>();
  return { ...actual, apiRaw: vi.fn() };
});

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

describe('Feature Lab production requests', () => {
  beforeEach(() => {
    vi.mocked(apiRaw).mockReset();
    vi.mocked(apiRaw).mockResolvedValue({
      status: 202,
      ok: true,
      duration_ms: 12,
      request_id: 'raw-request-1',
      content_type: 'application/json',
      body: { job_id: 42 },
      text: '{"job_id":42}',
    });
  });

  it('sends the typed confirmation with a raw mutating request', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <FeatureLabPage />
      </ToastProvider>,
    );

    await user.selectOptions(screen.getByLabelText('Method'), 'POST');
    await user.clear(screen.getByLabelText('Path'));
    await user.type(screen.getByLabelText('Path'), '/admin/scores/recompute');
    fireEvent.change(screen.getByLabelText('Body'), {
      target: { value: '{"reason":"manual test"}' },
    });
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(
      screen.getByRole('dialog', {
        name: 'Send mutating request to production',
      }),
    ).toBeInTheDocument();
    expect(apiRaw).not.toHaveBeenCalled();

    await user.type(
      screen.getByLabelText(/type production to confirm/i),
      'production',
    );
    await user.click(screen.getByRole('button', { name: 'Send request' }));

    await waitFor(() => {
      expect(apiRaw).toHaveBeenCalledWith(
        'POST',
        '/admin/scores/recompute',
        { reason: 'manual test' },
        { confirmation: 'production' },
      );
    });
  });
});