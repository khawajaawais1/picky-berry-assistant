import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import type { AuditEntry, AuditResponse } from '../api/types';
import {
  isUnsupportedTargetFilter,
  useAuditTargetFilter,
} from '../lib/auditTargetFilter';
import { formatDate, formatRelative } from '../lib/format';
import { useApi } from '../lib/useApi';
import { Badge, Card, ErrorState, Loading } from './ui';
import { VisibilityBadge } from './VisibilityBadge';

/** Read the flags array from an audit before/after object without trusting JSON shape. */
export function visibilityFlags(
  data: Record<string, unknown> | null,
): string[] | null {
  const flags = data?.flags;
  if (!Array.isArray(flags)) return null;
  return flags.filter((flag): flag is string => typeof flag === 'string');
}

export function visibilityFlagsLabel(flags: string[] | null): string {
  if (flags === null) return 'not recorded';
  return flags.length === 0 ? 'no flags' : flags.join(' · ');
}

function entryVerdict(entry: AuditEntry): string | null {
  const verdict = entry.detail?.verdict;
  return typeof verdict === 'string' ? verdict : null;
}

function entryReason(entry: AuditEntry): string | null {
  if (entry.reason) return entry.reason;
  const reason = entry.detail?.reason;
  return typeof reason === 'string' ? reason : null;
}

function verdictLabel(entry: AuditEntry): string {
  const verdict = entryVerdict(entry);
  if (entry.outcome === 'failure') {
    return verdict ? `Rejected ${verdict}` : 'Rejected visibility change';
  }
  if (verdict === 'hide') return 'Hidden';
  if (verdict === 'restore') return 'Restored';
  return 'Visibility changed';
}

function FlagsCell({
  label,
  flags,
}: {
  label: string;
  flags: string[] | null;
}) {
  return (
    <div className="visibility-history-flags">
      <span className="eyebrow">{label}</span>
      {flags === null ? (
        <span className="muted small">Not recorded</span>
      ) : (
        <>
          <VisibilityBadge flags={flags} />
          <code className="mono small">{visibilityFlagsLabel(flags)}</code>
        </>
      )}
    </div>
  );
}

/** One audit row shared by the moderation history and the audit drawer. */
export function ReportVisibilityEntry({ entry }: { entry: AuditEntry }) {
  const before = visibilityFlags(entry.before_data);
  const after = visibilityFlags(entry.after_data);
  const reason = entryReason(entry);
  const actor = entry.actor_id ? (
    <Link className="cell-title" to={`/users/${entry.actor_id}`}>
      {entry.actor_email ?? 'Deleted account'}
    </Link>
  ) : (
    <span>System</span>
  );

  return (
    <article
      className="visibility-history-entry"
      aria-label={`${verdictLabel(entry)} visibility change`}
    >
      <div className="visibility-history-head">
        <Badge
          tone={
            entry.outcome === 'failure'
              ? 'bad'
              : entryVerdict(entry) === 'restore'
                ? 'good'
                : 'warn'
          }
        >
          {verdictLabel(entry)}
        </Badge>
        <span
          className="muted small"
          title={entry.created_at ?? undefined}
        >
          {formatRelative(entry.created_at)} · {formatDate(entry.created_at)}
        </span>
      </div>

      <div className="visibility-history-meta">
        <span>
          <span className="muted">Actor</span> {actor}
        </span>
        <span>
          <span className="muted">Reason</span>{' '}
          {reason ?? <span className="muted">No reason recorded</span>}
        </span>
      </div>

      <div className="visibility-history-transition">
        <FlagsCell label="Before" flags={before} />
        <span className="visibility-history-arrow" aria-hidden="true">
          →
        </span>
        <FlagsCell label="After" flags={after} />
      </div>

      {entry.request_id ? (
        <p className="mono small muted visibility-history-request">
          Request {entry.request_id}
        </p>
      ) : null}
    </article>
  );
}

/** Fetch and render one report's visibility audit trail, newest first. */
export function ReportVisibilityHistory({ reportId }: { reportId: string }) {
  // Ask for the exact target first. An API built before that filter answers
  // 422 VALIDATION_ERROR; only then fetch the newest visibility entries and
  // filter in the browser, saying so instead of claiming the report has none.
  const { fallback, reportUnsupported } = useAuditTargetFilter();
  const params = new URLSearchParams({
    target_type: 'report',
    action: 'report.visibility',
    page: '1',
    page_size: '50',
  });
  if (!fallback) params.set('target_id', reportId);
  const { data, error, loading, reload } = useApi<AuditResponse>(
    `/admin/audit?${params.toString()}`,
  );

  useEffect(() => {
    reportUnsupported(error);
  }, [error, reportUnsupported]);

  const entries = fallback
    ? (data?.entries.filter((entry) => entry.target_id === reportId) ?? [])
    : (data?.entries ?? []);

  return (
    <Card
      title="Visibility history"
      subtitle="Every hide and restore verdict, with the actor, reason and flags at the time."
      actions={
        <Link
          className="text-link"
          to={`/audit?target_type=report&target_id=${encodeURIComponent(reportId)}`}
        >
          Open audit log
        </Link>
      }
    >
      {error && !isUnsupportedTargetFilter(error) ? (
        <ErrorState error={error} onRetry={reload} />
      ) : loading && !data ? (
        <Loading label="Reading visibility history…" />
      ) : !data ? null : entries.length === 0 ? (
        <p className="muted small">
          {fallback
            ? 'No visibility changes for this report in the newest 50 visibility entries. This API cannot filter by target, so older changes may not appear here.'
            : 'No visibility changes recorded for this report yet.'}
        </p>
      ) : (
        <>
          <div
            className="visibility-history"
            aria-label="Report visibility history"
          >
            {entries.map((entry) => (
              <ReportVisibilityEntry key={entry.id} entry={entry} />
            ))}
          </div>
          {fallback ? (
            <p className="muted small">
              This API cannot filter by target; showing the newest 50
              visibility entries, so older changes may be missing.
            </p>
          ) : null}
        </>
      )}
    </Card>
  );
}
