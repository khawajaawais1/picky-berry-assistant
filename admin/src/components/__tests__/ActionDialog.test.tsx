import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ActionDialog } from '../ActionDialog';

describe('ActionDialog', () => {
  it('states the consequence and requires a reason before confirming', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    render(
      <ActionDialog
        open
        title="Revoke sessions"
        consequence="All 3 active sessions for picker@example.com will stop refreshing."
        confirmLabel="Revoke sessions"
        reasonLabel="Why are you revoking these sessions?"
        onClose={onClose}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByText(/all 3 active sessions/i)).toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: 'Revoke sessions' });
    expect(confirm).toBeDisabled();

    await user.type(
      screen.getByLabelText(/why are you revoking/i),
      '  suspected compromise  ',
    );
    expect(confirm).toBeEnabled();
    await user.click(confirm);

    expect(onConfirm).toHaveBeenCalledWith('suspected compromise', '');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('requires the typed production phrase before confirming a destructive action', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <ActionDialog
        open
        destructive
        environment="production"
        title="Hide report"
        consequence="The report will leave public reads."
        confirmLabel="Hide report"
        onClose={() => undefined}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByText(/production target/i)).toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: 'Hide report' });
    expect(confirm).toBeDisabled();

    await user.type(screen.getByLabelText(/reason/i), 'bad report');
    expect(confirm).toBeDisabled();

    const confirmation = screen.getByLabelText(/type production to confirm/i);
    await user.type(confirmation, 'production');
    expect(confirmation).toHaveFocus();
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith('bad report', 'production');
  });

  it('does not show the production phrase outside production', () => {
    render(
      <ActionDialog
        open
        destructive
        environment="staging"
        title="Hide report"
        consequence="The report will leave public reads."
        confirmLabel="Hide report"
        onClose={() => undefined}
        onConfirm={() => undefined}
      />,
    );

    expect(screen.queryByLabelText(/type production to confirm/i)).toBeNull();
    expect(screen.queryByText(/production target/i)).toBeNull();
  });

  it('closes on Escape and does not confirm', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    render(
      <ActionDialog
        open
        title="Change role"
        consequence="The account will gain every admin route."
        confirmLabel="Change role"
        onClose={onClose}
        onConfirm={onConfirm}
      />,
    );

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('shows a server error and blocks a second submit while busy', () => {
    render(
      <ActionDialog
        open
        busy
        title="Revoke sessions"
        consequence="All active sessions will stop refreshing."
        confirmLabel="Revoke sessions"
        error="The API refused this request (request req-1)."
        onClose={() => undefined}
        onConfirm={() => undefined}
        requireReason={false}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/api refused/i);
    expect(screen.getByRole('button', { name: 'Working…' })).toBeDisabled();
  });

  it('can demand a longer reason and an extra valid field before confirming', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    const { rerender } = render(
      <ActionDialog
        open
        minReasonLength={10}
        extraValid={false}
        title="Set trust"
        consequence="Trust changes the weight of this user's reports."
        confirmLabel="Set trust"
        onClose={() => undefined}
        onConfirm={onConfirm}
      >
        <label>
          New trust
          <input aria-label="New trust" />
        </label>
      </ActionDialog>,
    );

    expect(screen.getByLabelText('New trust')).toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: 'Set trust' });
    await user.type(screen.getByLabelText('Reason'), 'too short');
    expect(confirm).toBeDisabled();

    await user.type(screen.getByLabelText('Reason'), ' and now long enough');
    expect(confirm).toBeDisabled();

    rerender(
      <ActionDialog
        open
        minReasonLength={10}
        extraValid
        title="Set trust"
        consequence="Trust changes the weight of this user's reports."
        confirmLabel="Set trust"
        onClose={() => undefined}
        onConfirm={onConfirm}
      >
        <input aria-label="New trust" />
      </ActionDialog>,
    );
    expect(screen.getByRole('button', { name: 'Set trust' })).toBeEnabled();
  });
});
