import type { AppEnvironment } from '../lib/environment';
import { ActionDialog } from './ActionDialog';

export function ConfirmDialog({
  open,
  title,
  consequence,
  confirmLabel,
  requireReason = true,
  destructive = false,
  environment,
  busy = false,
  error = null,
  tone = 'default',
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  consequence: string;
  confirmLabel: string;
  requireReason?: boolean;
  destructive?: boolean;
  environment?: AppEnvironment;
  busy?: boolean;
  error?: string | null;
  tone?: 'danger' | 'primary' | 'default';
  onClose: () => void;
  onConfirm: (reason: string, confirmation: string) => void;
}) {
  return (
    <ActionDialog
      open={open}
      title={title}
      consequence={consequence}
      confirmLabel={confirmLabel}
      requireReason={requireReason}
      destructive={destructive}
      environment={environment}
      busy={busy}
      error={error}
      tone={tone}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}
