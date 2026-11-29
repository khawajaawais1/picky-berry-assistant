import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { PinoLogger } from 'nestjs-pino';
import type { QueryResultRow } from 'pg';
import { DbService } from '../db/db.service';
import type { OperationsHealthCheck } from '../admin/operations-health';
import { OperationsHealthService } from './operations-health.service';

export interface OpsAlertRunResult {
  enabled: boolean;
  sent: number;
  failed: number;
  skipped: number;
}

type AlertKind = 'alert' | 'recovery';
type AlertFormat = 'json' | 'slack';

interface AlertStateRow {
  check_id: string;
  notified_status: string | null;
  notified_at: Date | null;
}

export type OperationsAlertAction = 'ops.alert' | 'ops.alert.recovery';
export type OperationsAlertKind = 'alert' | 'recovery';
export type OperationsAlertTransition =
  | 'initial'
  | 'escalation'
  | 'recovery'
  | 'update';

export interface OperationsAlertEntry {
  id: number;
  action: OperationsAlertAction;
  kind: OperationsAlertKind;
  transition: OperationsAlertTransition;
  check_id: string;
  label: string | null;
  status: 'ok' | 'warn' | 'fail';
  previous_status: 'ok' | 'warn' | 'fail' | null;
  delivery: 'delivered' | 'failed';
  response_status: number | null;
  error: string | null;
  request_id: string | null;
  created_at: string;
}

export interface OperationsAlertsResponse {
  alerts: OperationsAlertEntry[];
}

interface AlertAuditRow extends QueryResultRow {
  id: string | number;
  action: string;
  target_id: string | null;
  detail: Record<string, unknown> | null;
  outcome: string;
  request_id: string | null;
  created_at: Date | string;
}

interface DeliveryResult {
  ok: boolean;
  status: number | null;
  error: string | null;
}

const FAILURE_LIMIT = 300;

@Injectable()
export class OpsAlertsService {
  constructor(
    private readonly config: ConfigService,
    private readonly health: OperationsHealthService,
    private readonly database: DbService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(OpsAlertsService.name);
  }

  /**
   * Reads the same operations health snapshot the panel shows and pushes any
   * warn/fail check (or recovery) to the configured webhook. State lives in
   * `ops_alert_state` so a restart does not repeat an unchanged alert, and every
   * delivery attempt is written to the append-only audit log.
   */
  async evaluate(now: Date = new Date()): Promise<OpsAlertRunResult> {
    const enabled = this.config.get<boolean>('OPS_ALERTS_ENABLED', false);
    const webhookUrl = this.config
      .get<string>('OPS_ALERTS_WEBHOOK_URL', '')
      .trim();
    if (!enabled || webhookUrl === '') {
      return { enabled: false, sent: 0, failed: 0, skipped: 0 };
    }

    const format: AlertFormat =
      this.config.get<string>('OPS_ALERTS_WEBHOOK_FORMAT', 'json') === 'slack'
        ? 'slack'
        : 'json';
    const minimum =
      this.config.get<string>('OPS_ALERTS_MIN_STATUS', 'warn') === 'fail'
        ? 'fail'
        : 'warn';
    const cooldownMs =
      Math.max(1, this.config.get<number>('OPS_ALERTS_COOLDOWN_MINUTES', 60)) *
      60_000;
    const timeoutMs = Math.max(
      1000,
      this.config.get<number>('OPS_ALERTS_TIMEOUT_MS', 5000),
    );
    const panelUrl = this.config.get<string>('OPS_ALERTS_PANEL_URL', '').trim();

    const health = await this.health.operationsHealth(now);
    const stateRows = await this.database.pool.query<AlertStateRow>(
      `SELECT check_id, notified_status, notified_at
       FROM ops_alert_state`,
    );
    const state = new Map(
      stateRows.rows.map((row) => [row.check_id, row] as const),
    );
    const requestId = randomUUID();
    let sent = 0;
    let failed = 0;
    let skipped = 0;

    for (const check of health.checks) {
      const previous = state.get(check.id);
      const previousStatus = previous?.notified_status ?? null;
      const active =
        minimum === 'fail' ? check.status === 'fail' : check.status !== 'ok';

      let kind: AlertKind | null = null;
      if (active) {
        const unchanged = previousStatus === check.status;
        const cooledDown = previous?.notified_at
          ? now.getTime() - new Date(previous.notified_at).getTime() <
            cooldownMs
          : false;
        if (unchanged && cooledDown) skipped += 1;
        else kind = 'alert';
      } else if (previousStatus === 'warn' || previousStatus === 'fail') {
        kind = 'recovery';
      } else if (check.status !== 'ok') {
        // Degraded but below the configured minimum, so deliberately not sent.
        skipped += 1;
      }

      let notifiedStatus: string | null = null;
      let notifiedAt: Date | null = null;
      if (kind) {
        const delivery = await this.deliver(
          webhookUrl,
          format,
          kind,
          check,
          previousStatus,
          panelUrl,
          timeoutMs,
        );
        if (delivery.ok) {
          sent += 1;
          notifiedStatus = kind === 'recovery' ? 'ok' : check.status;
          notifiedAt = now;
        } else {
          failed += 1;
        }
        await this.recordAudit(
          requestId,
          kind,
          check,
          previousStatus,
          delivery,
        );
      }

      await this.upsertState(check, notifiedStatus, notifiedAt);
    }

    return { enabled: true, sent, failed, skipped };
  }

  /**
   * The audit side of alerting, in the shape the operations panel renders. Only the
   * explicit fields below are returned: the webhook URL and arbitrary audit detail never
   * cross this boundary.
   */
  async recent(limit = 10): Promise<OperationsAlertsResponse> {
    const result = await this.database.pool.query<AlertAuditRow>(
      `SELECT id, action, target_id, detail, outcome, request_id, created_at
       FROM audit_log
       WHERE target_type = 'operations'
         AND action IN ('ops.alert', 'ops.alert.recovery')
       ORDER BY created_at DESC, id DESC
       LIMIT $1`,
      [limit],
    );
    const alerts: OperationsAlertEntry[] = [];
    for (const row of result.rows) {
      const mapped = mapAlertRow(row);
      if (mapped) alerts.push(mapped);
    }
    return { alerts };
  }

  private async deliver(
    url: string,
    format: AlertFormat,
    kind: AlertKind,
    check: OperationsHealthCheck,
    previousStatus: string | null,
    panelUrl: string,
    timeoutMs: number,
  ): Promise<DeliveryResult> {
    const body =
      format === 'slack'
        ? {
            text: this.slackText(kind, check, previousStatus, panelUrl),
          }
        : this.jsonPayload(kind, check, previousStatus, panelUrl);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        return {
          ok: false,
          status: response.status,
          error: (text.trim() || `HTTP ${response.status}`).slice(
            0,
            FAILURE_LIMIT,
          ),
        };
      }
      try {
        await response.body?.cancel();
      } catch {
        // The notification is already accepted; a body read cannot undo it.
      }
      return { ok: true, status: response.status, error: null };
    } catch (error) {
      return {
        ok: false,
        status: null,
        error: describeError(error).slice(0, FAILURE_LIMIT),
      };
    }
  }

  private jsonPayload(
    kind: AlertKind,
    check: OperationsHealthCheck,
    previousStatus: string | null,
    panelUrl: string,
  ): Record<string, unknown> {
    return {
      event: 'ops_alert',
      kind,
      generated_at: check.checked_at,
      status: check.status,
      previous_status: previousStatus ?? 'ok',
      check: {
        id: check.id,
        label: check.label,
        value: check.value,
        threshold: check.threshold,
        detail: check.detail,
        owner: check.owner,
        runbook: check.runbook,
      },
      url: panelUrl === '' ? null : operationsUrl(panelUrl),
    };
  }

  private slackText(
    kind: AlertKind,
    check: OperationsHealthCheck,
    previousStatus: string | null,
    panelUrl: string,
  ): string {
    const icon =
      kind === 'recovery'
        ? ':white_check_mark:'
        : check.status === 'fail'
          ? ':rotating_light:'
          : ':warning:';
    const headline =
      kind === 'recovery'
        ? `${check.label} recovered`
        : check.status === 'fail'
          ? `${check.label} needs attention`
          : `${check.label} is degraded`;
    const previous =
      previousStatus && previousStatus !== check.status
        ? ` (was ${previousStatus})`
        : '';
    const link =
      panelUrl === '' ? '' : `\n<${operationsUrl(panelUrl)}|Open Operations>`;
    return `${icon} *${headline}*${previous}\n${check.value} · ${check.detail}\nOwner: ${check.owner}\nRunbook: ${check.runbook}${link}`;
  }

  private async recordAudit(
    requestId: string,
    kind: AlertKind,
    check: OperationsHealthCheck,
    previousStatus: string | null,
    delivery: DeliveryResult,
  ): Promise<void> {
    const detail = {
      kind,
      label: check.label,
      status: check.status,
      previous_status: previousStatus ?? 'ok',
      value: check.value,
      threshold: check.threshold,
      delivery: delivery.ok ? 'delivered' : 'failed',
      response_status: delivery.status,
      error: delivery.error,
    };
    try {
      await this.database.pool.query(
        `INSERT INTO audit_log
           (actor_id, action, target_type, target_id, detail, request_id,
            reason, outcome)
         VALUES (NULL, $1, 'operations', $2, $3::jsonb, $4, NULL, $5)`,
        [
          kind === 'recovery' ? 'ops.alert.recovery' : 'ops.alert',
          check.id,
          JSON.stringify(detail),
          requestId,
          delivery.ok ? 'success' : 'failure',
        ],
      );
    } catch (error) {
      this.logger.error(
        { err: error, check_id: check.id, request_id: requestId },
        'Could not record an operations alert in the audit log',
      );
    }
  }

  private async upsertState(
    check: OperationsHealthCheck,
    notifiedStatus: string | null,
    notifiedAt: Date | null,
  ): Promise<void> {
    await this.database.pool.query(
      `INSERT INTO ops_alert_state
         (check_id, status, last_value, notified_status, notified_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (check_id) DO UPDATE SET
         status = EXCLUDED.status,
         last_value = EXCLUDED.last_value,
         notified_status = COALESCE(
           EXCLUDED.notified_status,
           ops_alert_state.notified_status
         ),
         notified_at = COALESCE(EXCLUDED.notified_at, ops_alert_state.notified_at),
         updated_at = now()`,
      [check.id, check.status, check.value, notifiedStatus, notifiedAt],
    );
  }
}

function mapAlertRow(row: AlertAuditRow): OperationsAlertEntry | null {
  if (!row.target_id) return null;
  const detail = row.detail ?? {};
  const status = asHealthStatus(detail.status);
  const previousStatus = asHealthStatus(detail.previous_status);
  const createdAt = new Date(row.created_at);
  if (!status || Number.isNaN(createdAt.getTime())) return null;

  const kind: OperationsAlertKind =
    row.action === 'ops.alert.recovery' || detail.kind === 'recovery'
      ? 'recovery'
      : 'alert';
  const transition: OperationsAlertTransition =
    kind === 'recovery'
      ? 'recovery'
      : previousStatus === null || previousStatus === 'ok'
        ? 'initial'
        : severity(status) > severity(previousStatus)
          ? 'escalation'
          : 'update';

  return {
    id: Number(row.id),
    action: kind === 'recovery' ? 'ops.alert.recovery' : 'ops.alert',
    kind,
    transition,
    check_id: row.target_id,
    label:
      typeof detail.label === 'string' && detail.label.trim() !== ''
        ? detail.label
        : null,
    status,
    previous_status: previousStatus,
    delivery:
      detail.delivery === 'failed' || row.outcome === 'failure'
        ? 'failed'
        : 'delivered',
    response_status: finiteNumber(detail.response_status),
    error:
      typeof detail.error === 'string' && detail.error.trim() !== ''
        ? detail.error
        : null,
    request_id: row.request_id,
    created_at: createdAt.toISOString(),
  };
}

function asHealthStatus(value: unknown): 'ok' | 'warn' | 'fail' | null {
  return value === 'ok' || value === 'warn' || value === 'fail' ? value : null;
}

function severity(status: 'ok' | 'warn' | 'fail'): number {
  return status === 'fail' ? 2 : status === 'warn' ? 1 : 0;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function operationsUrl(panelUrl: string): string {
  return `${panelUrl.replace(/\/+$/, '')}/operations`;
}

function describeError(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  return String(error);
}
