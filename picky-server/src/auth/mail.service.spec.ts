import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { MailService } from './mail.service';

const LINK = 'https://app.example/reset-password?token=abc123';

function build(settings: Record<string, string>, fetchImpl: jest.Mock) {
  const logger = {
    setContext: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };
  const config = {
    get: (key: string, fallback?: unknown) => settings[key] ?? fallback,
  } as unknown as ConfigService;
  const service = new MailService(
    config,
    logger as unknown as PinoLogger,
    fetchImpl as unknown as typeof fetch,
  );
  return { service, logger };
}

const resend = {
  MAIL_MODE: 'resend',
  RESEND_API_KEY: 're_secret_key',
  MAIL_FROM: 'Picky <no-reply@picky.example>',
};

describe('MailService', () => {
  it('sends nothing in console mode and never logs the link', async () => {
    const fetchImpl = jest.fn();
    const { service, logger } = build({ MAIL_MODE: 'console' }, fetchImpl);

    await service.sendPasswordReset('user-1', 'a@example.com', LINK);

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(JSON.stringify(logger.info.mock.calls)).not.toContain('abc123');
  });

  it('posts a bilingual reset email to Resend', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    const { service } = build(resend, fetchImpl);

    await service.sendPasswordReset('user-1', 'a@example.com', LINK);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).authorization).toBe(
      'Bearer re_secret_key',
    );
    const body = JSON.parse(init.body as string) as {
      from: string;
      to: string[];
      subject: string;
      text: string;
    };
    expect(body.from).toBe(resend.MAIL_FROM);
    expect(body.to).toEqual(['a@example.com']);
    expect(body.subject).toMatch(/password/i);
    expect(body.subject).toMatch(/salasana/i);
    expect(body.text).toContain(LINK);
  });

  it('sends a verification email with its own subject', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    const { service } = build(resend, fetchImpl);

    await service.sendVerification('user-1', 'a@example.com', LINK);

    const [, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as { subject: string };
    expect(body.subject).toMatch(/verify/i);
  });

  it('does not throw when the provider rejects, and logs neither link, key nor address', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({ ok: false, status: 500 });
    const { service, logger } = build(resend, fetchImpl);

    await expect(
      service.sendPasswordReset('user-1', 'a@example.com', LINK),
    ).resolves.toBeUndefined();

    const logged = JSON.stringify([
      logger.warn.mock.calls,
      logger.error.mock.calls,
    ]);
    expect(logged).toContain('user-1');
    for (const secret of ['abc123', 're_secret_key', 'a@example.com']) {
      expect(logged).not.toContain(secret);
    }
  });

  it('does not throw when the network fails', async () => {
    const fetchImpl = jest.fn().mockRejectedValue(new Error('network down'));
    const { service } = build(resend, fetchImpl);

    await expect(
      service.sendPasswordReset('user-1', 'a@example.com', LINK),
    ).resolves.toBeUndefined();
  });
});
