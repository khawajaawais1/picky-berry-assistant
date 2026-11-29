import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';

export const MAIL_FETCH = 'MAIL_FETCH';

const RESEND_URL = 'https://api.resend.com/emails';
const SEND_TIMEOUT_MS = 8_000;

interface Message {
  subject: string;
  text: string;
}

/**
 * Sends account mail. `console` mode sends nothing (local development); `resend` posts to the
 * Resend HTTP API. A link is a credential, and so are the API key and the address: none of them is
 * ever logged, and a delivery failure never throws, so a password-reset request answers the same
 * whether or not the account exists and whether or not the mail went out.
 */
@Injectable()
export class MailService {
  private readonly send: typeof fetch;

  constructor(
    private readonly config: ConfigService,
    private readonly logger: PinoLogger,
    @Optional() @Inject(MAIL_FETCH) fetchImpl?: typeof fetch,
  ) {
    this.logger.setContext(MailService.name);
    this.send = fetchImpl ?? fetch;
  }

  sendVerification(userId: string, email: string, link: string): Promise<void> {
    return this.deliver('verification', userId, email, {
      subject: 'Verify your Picky email / Vahvista Picky-sähköpostisi',
      text: `Open this link to verify your email:\n${link}\n\nAvaa tämä linkki vahvistaaksesi sähköpostisi:\n${link}\n`,
    });
  }

  sendPasswordReset(
    userId: string,
    email: string,
    link: string,
  ): Promise<void> {
    return this.deliver('password reset', userId, email, {
      subject: 'Reset your Picky password / Palauta Picky-salasanasi',
      text: `Open this link to choose a new password. If you did not ask for it, ignore this email:\n${link}\n\nAvaa tämä linkki valitaksesi uuden salasanan. Jos et pyytänyt tätä, ohita viesti:\n${link}\n`,
    });
  }

  private async deliver(
    kind: string,
    userId: string,
    email: string,
    message: Message,
  ): Promise<void> {
    if (this.config.get<string>('MAIL_MODE', 'console') !== 'resend') {
      this.logger.info(
        { user_id: userId },
        `Email ${kind} requested; console mode sends nothing.`,
      );
      return;
    }
    try {
      const response = await this.send(RESEND_URL, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.config.get<string>('RESEND_API_KEY', '')}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          from: this.config.get<string>('MAIL_FROM', ''),
          to: [email],
          subject: message.subject,
          text: message.text,
        }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      if (!response.ok) {
        this.logger.warn(
          { user_id: userId, status: response.status },
          `Email ${kind} was rejected by the mail provider.`,
        );
      }
    } catch {
      this.logger.error(
        { user_id: userId },
        `Email ${kind} could not be sent.`,
      );
    }
  }
}
