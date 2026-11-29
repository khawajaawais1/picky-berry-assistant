import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { DbService } from '../db/db.service';
import type {
  OperationsHealth,
  OperationsHealthCheck,
} from '../admin/operations-health';
import { OperationsHealthService } from './operations-health.service';
import { OpsAlertsService } from './ops-alerts.service';

const NOW = new Date('2026-11-29T12:00:00.000Z');

interface FetchResult {
  ok: boolean;
  status: number;
  text: () => Promise<string>;
  body?: { cancel: () => Promise<void> } | null;
}

type FetchMock = jest.Mock<Promise<FetchResult>, [string, RequestInit]>;

interface QueryResult {
  rows: unknown[];
}

type QueryMock = jest.Mock<Promise<QueryResult>, [string, unknown[]?]>;

function check(
  id: string,
  status: OperationsHealthCheck['status'],
  overrides: Partial<OperationsHealthCheck> = {},
): OperationsHealthCheck {
  return {
    id,
    label: id === 'coverage' ? 'Score coverage' : 'Queue age',
    status,
    value: status === 'ok' ? '98%' : '82%',
    threshold: '≥ 95% of zones',
    detail: 'Detail for the operator.',
    owner: 'Data + scoring',
    runbook: 'Check the latest ingest and recompute jobs.',
    href: '/jobs',
    checked_at: NOW.toISOString(),
    ...overrides,
  };
}

function healthWith(checks: OperationsHealthCheck[]): OperationsHealth {
  const status = checks.some((item) => item.status === 'fail')
    ? 'fail'
    : checks.some((item) => item.status === 'warn')
      ? 'warn'
      : 'ok';
  return {
    generated_at: NOW.toISOString(),
    status,
    checks,
    unavailable: [],
  };
}

function config(overrides: Record<string, unknown> = {}): ConfigService {
  const values: Record<string, unknown> = {
    OPS_ALERTS_ENABLED: true,
    OPS_ALERTS_WEBHOOK_URL: 'https://hooks.example.test/ops',
    OPS_ALERTS_WEBHOOK_FORMAT: 'json',
    OPS_ALERTS_MIN_STATUS: 'warn',
    OPS_ALERTS_COOLDOWN_MINUTES: 60,
    OPS_ALERTS_TIMEOUT_MS: 5000,
    OPS_ALERTS_PANEL_URL: 'https://admin.example.test',
    ...overrides,
  };
  return {
    get: (key: string, fallback: unknown) =>
      key in values ? values[key] : fallback,
  } as unknown as ConfigService;
}

interface Harness {
  service: OpsAlertsService;
  query: QueryMock;
  fetch: FetchMock;
  logger: { setContext: jest.Mock; warn: jest.Mock; error: jest.Mock };
  health: { operationsHealth: jest.Mock };
}

function harness(
  checks: OperationsHealthCheck[],
  options: {
    config?: Record<string, unknown>;
    state?: Array<{
      check_id: string;
      notified_status: string | null;
      notified_at: Date | null;
    }>;
  } = {},
): Harness {
  const query: QueryMock = jest.fn<
    Promise<QueryResult>,
    [string, unknown[]?]
  >();
  query.mockImplementation((sql) =>
    Promise.resolve({
      rows: sql.includes('FROM ops_alert_state') ? (options.state ?? []) : [],
    }),
  );
  const fetchMock: FetchMock = jest.fn<
    Promise<FetchResult>,
    [string, RequestInit]
  >();
  fetchMock.mockResolvedValue({
    ok: true,
    status: 204,
    text: () => Promise.resolve(''),
    body: null,
  });
  global.fetch = fetchMock as unknown as typeof fetch;
  const logger = {
    setContext: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };
  const health = {
    operationsHealth: jest.fn().mockResolvedValue(healthWith(checks)),
  };
  const service = new OpsAlertsService(
    config(options.config),
    health as unknown as OperationsHealthService,
    { pool: { query } } as unknown as DbService,
    logger as unknown as PinoLogger,
  );
  return { service, query, fetch: fetchMock, logger, health };
}

function payloadOf(fetchMock: FetchMock, index = 0): Record<string, unknown> {
  const body = fetchMock.mock.calls[index][1].body;
  if (typeof body !== 'string') {
    throw new Error('Expected a string webhook body.');
  }
  return JSON.parse(body) as Record<string, unknown>;
}

function auditCalls(query: QueryMock): unknown[][] {
  return query.mock.calls
    .filter(([sql]) => String(sql).includes('INSERT INTO audit_log'))
    .map(([, params]) => params ?? []);
}

function upsertCalls(query: QueryMock): unknown[][] {
  return query.mock.calls
    .filter(([sql]) => String(sql).includes('INSERT INTO ops_alert_state'))
    .map(([, params]) => params ?? []);
}

describe('OpsAlertsService', () => {
  it('does nothing when alerting is disabled', async () => {
    const { service, query, fetch, health } = harness(
      [check('coverage', 'warn')],
      { config: { OPS_ALERTS_ENABLED: false } },
    );

    await expect(service.evaluate(NOW)).resolves.toEqual({
      enabled: false,
      sent: 0,
      failed: 0,
      skipped: 0,
    });
    expect(health.operationsHealth).not.toHaveBeenCalled();
    expect(query).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does nothing when the webhook url is blank', async () => {
    const { service, fetch, health } = harness([check('coverage', 'warn')], {
      config: { OPS_ALERTS_WEBHOOK_URL: '' },
    });

    await service.evaluate(NOW);

    expect(health.operationsHealth).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('delivers every warn or fail check and audits each delivery', async () => {
    const { service, query, fetch } = harness([
      check('coverage', 'warn', { value: '82%' }),
      check('queue-age', 'fail', { value: '7 overdue' }),
      check('freshness', 'ok'),
    ]);

    const result = await service.evaluate(NOW);

    expect(result).toEqual({ enabled: true, sent: 2, failed: 0, skipped: 0 });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(payloadOf(fetch)).toMatchObject({
      event: 'ops_alert',
      kind: 'alert',
      status: 'warn',
      previous_status: 'ok',
      check: expect.objectContaining({
        id: 'coverage',
        value: '82%',
      }) as unknown,
      url: 'https://admin.example.test/operations',
    });

    const audits = auditCalls(query);
    expect(audits).toHaveLength(2);
    expect(audits[0]).toEqual([
      'ops.alert',
      'coverage',
      expect.stringContaining('"kind":"alert"'),
      expect.any(String),
      'success',
    ]);
    expect(String(audits[0][2])).toContain('"status":"warn"');
    expect(audits[1]).toEqual([
      'ops.alert',
      'queue-age',
      expect.stringContaining('"status":"fail"'),
      expect.any(String),
      'success',
    ]);
  });

  it('skips an unchanged status inside the cooldown but still records it', async () => {
    const { service, query, fetch } = harness([check('coverage', 'warn')], {
      state: [
        {
          check_id: 'coverage',
          notified_status: 'warn',
          notified_at: new Date(NOW.getTime() - 10 * 60 * 1000),
        },
      ],
    });

    const result = await service.evaluate(NOW);

    expect(result).toEqual({ enabled: true, sent: 0, failed: 0, skipped: 1 });
    expect(fetch).not.toHaveBeenCalled();
    const upserts = upsertCalls(query);
    expect(upserts).toHaveLength(1);
    expect(upserts[0]).toEqual(['coverage', 'warn', '82%', null, null]);
  });

  it('escalates to fail even inside the cooldown', async () => {
    const { service, fetch } = harness([check('coverage', 'fail')], {
      state: [
        {
          check_id: 'coverage',
          notified_status: 'warn',
          notified_at: new Date(NOW.getTime() - 10 * 60 * 1000),
        },
      ],
    });

    await service.evaluate(NOW);

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(payloadOf(fetch)).toMatchObject({
      kind: 'alert',
      status: 'fail',
      previous_status: 'warn',
    });
  });

  it('notifies recovery when a previously alerted check is healthy again', async () => {
    const { service, query, fetch } = harness([check('coverage', 'ok')], {
      state: [
        {
          check_id: 'coverage',
          notified_status: 'fail',
          notified_at: new Date(NOW.getTime() - 5 * 60 * 1000),
        },
      ],
    });

    const result = await service.evaluate(NOW);

    expect(result).toEqual({ enabled: true, sent: 1, failed: 0, skipped: 0 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(payloadOf(fetch)).toMatchObject({
      kind: 'recovery',
      status: 'ok',
      previous_status: 'fail',
    });
    const audits = auditCalls(query);
    expect(audits).toHaveLength(1);
    expect(audits[0]).toEqual([
      'ops.alert.recovery',
      'coverage',
      expect.stringContaining('"kind":"recovery"'),
      expect.any(String),
      'success',
    ]);
    expect(upsertCalls(query)[0]).toEqual(['coverage', 'ok', '98%', 'ok', NOW]);
  });

  it('records a failed delivery and leaves the check alertable', async () => {
    const { service, query, fetch } = harness([check('queue-age', 'fail')]);
    fetch.mockResolvedValue({
      ok: false,
      status: 503,
      text: () => Promise.resolve('upstream unavailable'),
      body: null,
    });

    const result = await service.evaluate(NOW);

    expect(result).toEqual({ enabled: true, sent: 0, failed: 1, skipped: 0 });
    const audits = auditCalls(query);
    expect(audits[0]).toEqual([
      'ops.alert',
      'queue-age',
      expect.stringContaining('"delivery":"failed"'),
      expect.any(String),
      'failure',
    ]);
    expect(String(audits[0][2])).toContain('"response_status":503');
    expect(upsertCalls(query)[0]).toEqual([
      'queue-age',
      'fail',
      '82%',
      null,
      null,
    ]);
  });

  it('uses a Slack text payload when configured', async () => {
    const { service, fetch } = harness([check('coverage', 'warn')], {
      config: { OPS_ALERTS_WEBHOOK_FORMAT: 'slack' },
    });

    await service.evaluate(NOW);

    const payload = payloadOf(fetch);
    expect(payload.text).toContain('Score coverage');
    expect(payload.text).toContain(
      'Check the latest ingest and recompute jobs.',
    );
    expect(payload).not.toHaveProperty('event');
  });

  it('alerts only on fail when the minimum status is fail', async () => {
    const { service, fetch } = harness(
      [check('coverage', 'warn'), check('queue-age', 'fail')],
      { config: { OPS_ALERTS_MIN_STATUS: 'fail' } },
    );

    const result = await service.evaluate(NOW);

    expect(result).toEqual({ enabled: true, sent: 1, failed: 0, skipped: 1 });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(payloadOf(fetch)).toMatchObject({
      check: expect.objectContaining({ id: 'queue-age' }) as unknown,
    });
  });
});

describe('OpsAlertsService recent deliveries', () => {
  function recentHarness(rows: unknown[]): {
    service: OpsAlertsService;
    query: QueryMock;
  } {
    const query: QueryMock = jest.fn<
      Promise<QueryResult>,
      [string, unknown[]?]
    >();
    query.mockResolvedValue({ rows });
    const logger = {
      setContext: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    };
    const service = new OpsAlertsService(
      config(),
      { operationsHealth: jest.fn() } as unknown as OperationsHealthService,
      { pool: { query } } as unknown as DbService,
      logger as unknown as PinoLogger,
    );
    return { service, query };
  }

  it('reads only operations alert rows and maps their delivery evidence', async () => {
    const { service, query } = recentHarness([
      {
        id: '17',
        action: 'ops.alert',
        target_id: 'coverage',
        detail: {
          kind: 'alert',
          label: 'Score coverage',
          status: 'warn',
          previous_status: 'ok',
          delivery: 'delivered',
          response_status: 204,
          error: null,
          webhook_url: 'https://hooks.example.test/secret',
        },
        outcome: 'success',
        request_id: 'run-17',
        created_at: new Date('2026-11-29T11:55:00.000Z'),
      },
      {
        id: '18',
        action: 'ops.alert',
        target_id: 'queue-age',
        detail: {
          kind: 'alert',
          label: 'Queue age',
          status: 'fail',
          previous_status: 'warn',
          delivery: 'failed',
          response_status: 503,
          error: 'upstream unavailable',
        },
        outcome: 'failure',
        request_id: 'run-18',
        created_at: new Date('2026-11-29T11:56:00.000Z'),
      },
      {
        id: '19',
        action: 'ops.alert.recovery',
        target_id: 'freshness',
        detail: {
          kind: 'recovery',
          label: 'Score freshness',
          status: 'ok',
          previous_status: 'fail',
          delivery: 'delivered',
          response_status: 204,
          error: null,
        },
        outcome: 'success',
        request_id: 'run-19',
        created_at: new Date('2026-11-29T11:57:00.000Z'),
      },
    ]);

    const result = await service.recent(10);

    const sql = String(query.mock.calls[0][0]);
    expect(sql).toContain("target_type = 'operations'");
    expect(sql).toContain("action IN ('ops.alert', 'ops.alert.recovery')");
    expect(sql).toContain('ORDER BY created_at DESC');
    expect(query.mock.calls[0][1]).toEqual([10]);
    expect(result.alerts).toEqual([
      expect.objectContaining({
        id: 17,
        action: 'ops.alert',
        kind: 'alert',
        transition: 'initial',
        check_id: 'coverage',
        label: 'Score coverage',
        status: 'warn',
        previous_status: 'ok',
        delivery: 'delivered',
        response_status: 204,
        error: null,
        request_id: 'run-17',
        created_at: '2026-11-29T11:55:00.000Z',
      }),
      expect.objectContaining({
        id: 18,
        transition: 'escalation',
        delivery: 'failed',
        response_status: 503,
        error: 'upstream unavailable',
      }),
      expect.objectContaining({
        id: 19,
        kind: 'recovery',
        transition: 'recovery',
        status: 'ok',
        previous_status: 'fail',
      }),
    ]);
    expect(JSON.stringify(result)).not.toContain('hooks.example.test');
  });

  it('drops malformed rows instead of breaking the panel', async () => {
    const { service } = recentHarness([
      {
        id: '20',
        action: 'ops.alert',
        target_id: 'coverage',
        detail: { status: 'exploded', previous_status: 'ok' },
        outcome: 'success',
        request_id: null,
        created_at: new Date('2026-11-29T11:58:00.000Z'),
      },
      {
        id: '21',
        action: 'ops.alert',
        target_id: null,
        detail: { status: 'warn', previous_status: 'ok' },
        outcome: 'success',
        request_id: null,
        created_at: new Date('2026-11-29T11:58:00.000Z'),
      },
    ]);

    const result = await service.recent(10);

    expect(result.alerts).toEqual([]);
  });
});
