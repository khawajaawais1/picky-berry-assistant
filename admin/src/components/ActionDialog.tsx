import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  CONSOLE_ENVIRONMENT,
  PRODUCTION_CONFIRMATION,
  requiresProductionConfirmation,
  type AppEnvironment,
} from '../lib/environment';
import { Button, Field } from './ui';

export function ActionDialog({
  open,
  title,
  consequence,
  confirmLabel,
  reasonLabel = 'Reason',
  reasonHint = 'This is written to the audit log.',
  requireReason = true,
  minReasonLength = 3,
  extraValid = true,
  children,
  destructive = false,
  environment = CONSOLE_ENVIRONMENT,
  tone = 'danger',
  busy = false,
  error = null,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  consequence: string;
  confirmLabel: string;
  reasonLabel?: string;
  reasonHint?: string;
  requireReason?: boolean;
  /** Shortest reason accepted; the API's own minimum for the action. */
  minReasonLength?: number;
  /** False while the extra fields in `children` are not valid. */
  extraValid?: boolean;
  /** Extra fields the action needs, drawn above the reason. */
  children?: ReactNode;
  destructive?: boolean;
  environment?: AppEnvironment;
  tone?: 'danger' | 'primary' | 'default';
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (reason: string, confirmation: string) => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const reasonId = useId();
  const confirmationId = useId();
  const [reason, setReason] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const confirmationRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const needsProductionConfirmation = requiresProductionConfirmation(
    destructive,
    environment,
  );

  useEffect(() => {
    if (!open) {
      setReason('');
      setConfirmation('');
      return;
    }
    const timer = window.setTimeout(() => {
      const focusTarget = requireReason
        ? inputRef.current
        : confirmationRef.current;
      focusTarget?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, requireReason]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        event.preventDefault();
        onClose();
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [href]',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const reasonReady = !requireReason || reason.trim().length >= minReasonLength;
  const confirmationReady =
    !needsProductionConfirmation ||
    confirmation.trim().toLowerCase() === PRODUCTION_CONFIRMATION;

  return (
    <div
      className="dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="dialog panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <div className="dialog-head">
          <div>
            <p className="eyebrow">Privileged action</p>
            <h2 id={titleId}>{title}</h2>
          </div>
          <Button
            className="small ghost"
            aria-label="Close dialog"
            disabled={busy}
            onClick={onClose}
          >
            Close
          </Button>
        </div>

        <p id={descriptionId} className="dialog-consequence">
          {consequence}
        </p>

        {needsProductionConfirmation ? (
          <div className="production-guard" role="note">
            <strong>Production target</strong>
            <span>
              This action runs against production. Type{' '}
              <code>{PRODUCTION_CONFIRMATION}</code> to unlock it.
            </span>
          </div>
        ) : null}

        {children}

        {requireReason ? (
          <Field label={reasonLabel} htmlFor={reasonId} hint={reasonHint}>
            <textarea
              ref={inputRef}
              id={reasonId}
              value={reason}
              rows={3}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Explain what you observed and why this action is needed."
            />
          </Field>
        ) : null}

        {needsProductionConfirmation ? (
          <Field
            label={`Type ${PRODUCTION_CONFIRMATION} to confirm`}
            htmlFor={confirmationId}
            hint="Required only when the target is production."
          >
            <input
              ref={confirmationRef}
              id={confirmationId}
              type="text"
              value={confirmation}
              autoComplete="off"
              spellCheck={false}
              placeholder={PRODUCTION_CONFIRMATION}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </Field>
        ) : null}

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="dialog-actions">
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={
              tone === 'danger'
                ? 'danger'
                : tone === 'primary'
                  ? 'primary'
                  : 'default'
            }
            loading={busy}
            disabled={!reasonReady || !confirmationReady || !extraValid}
            onClick={() =>
              onConfirm(
                reason.trim(),
                needsProductionConfirmation
                  ? confirmation.trim().toLowerCase()
                  : '',
              )
            }
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
