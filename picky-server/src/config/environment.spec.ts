import { validateEnvironment } from './environment';

const baseEnvironment = {
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/picky',
  JWT_SECRET: 'test-secret-with-at-least-thirty-two-characters',
};

describe('validateEnvironment', () => {
  it('rejects auth bypass in production', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnvironment,
        NODE_ENV: 'production',
        DEV_AUTH_BYPASS: 'true',
      }),
    ).toThrow('DEV_AUTH_BYPASS must be disabled in production.');
  });

  it('normalizes local defaults', () => {
    const config = validateEnvironment(baseEnvironment);
    expect(config.NODE_ENV).toBe('development');
    expect(config.DEV_AUTH_BYPASS).toBe(false);
  });

  it('keeps operations alerting off by default', () => {
    const config = validateEnvironment(baseEnvironment);
    expect(config.OPS_ALERTS_ENABLED).toBe(false);
    expect(config.OPS_ALERTS_WEBHOOK_URL).toBe('');
    expect(config.OPS_ALERTS_WEBHOOK_FORMAT).toBe('json');
    expect(config.OPS_ALERTS_MIN_STATUS).toBe('warn');
    expect(config.OPS_ALERTS_COOLDOWN_MINUTES).toBe(60);
  });

  it('rejects enabled operations alerts without a webhook url', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnvironment,
        OPS_ALERTS_ENABLED: 'true',
      }),
    ).toThrow('OPS_ALERTS_WEBHOOK_URL is required');
  });

  it('normalizes an explicit operations alert configuration', () => {
    const config = validateEnvironment({
      ...baseEnvironment,
      OPS_ALERTS_ENABLED: 'true',
      OPS_ALERTS_WEBHOOK_URL: 'https://hooks.example.test/ops',
      OPS_ALERTS_WEBHOOK_FORMAT: 'slack',
      OPS_ALERTS_MIN_STATUS: 'fail',
      OPS_ALERTS_COOLDOWN_MINUTES: '30',
      OPS_ALERTS_PANEL_URL: 'https://admin.example.test',
    });
    expect(config.OPS_ALERTS_ENABLED).toBe(true);
    expect(config.OPS_ALERTS_WEBHOOK_FORMAT).toBe('slack');
    expect(config.OPS_ALERTS_MIN_STATUS).toBe('fail');
    expect(config.OPS_ALERTS_COOLDOWN_MINUTES).toBe(30);
  });
});
