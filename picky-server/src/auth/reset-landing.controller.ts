import { Controller, Get, Query, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { Public } from '../common/decorators/public.decorator';

/** What `AuthService` issues: base64url, never longer than a few dozen characters. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

const PAGE = (body: string): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Picky</title>
<style>body{font:16px system-ui,sans-serif;margin:0;padding:32px 24px;max-width:28rem}a.b{display:inline-block;padding:12px 20px;background:#2f5d3a;color:#fff;border-radius:8px;text-decoration:none}</style>
</head>
<body>${body}</body>
</html>`;

/**
 * The page an emailed password-reset link opens (`/reset-password?token=…`). Mail clients open
 * https links, not app schemes, so this hands the token to the app through its `picky://` scheme.
 *
 * The token is a credential: the page is never cached or indexed, sends no referrer, and only a
 * token of the expected shape is placed in the app link. Nothing else from the request is echoed,
 * and the token is not logged here.
 */
@Controller('reset-password')
export class ResetLandingController {
  @Get()
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  landing(@Query('token') token: unknown, @Res() response: Response): void {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('X-Robots-Tag', 'noindex');
    response.type('text/html');

    if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) {
      response
        .status(400)
        .send(
          PAGE(
            '<h1>Link not valid</h1><p>This password reset link is incomplete. Request a new one in the Picky app.</p><p>Linkki ei kelpaa. Pyydä uusi linkki Picky-sovelluksessa.</p>',
          ),
        );
      return;
    }

    const target = `picky://reset-password?token=${token}`;
    response
      .status(200)
      .send(
        PAGE(
          `<h1>Open Picky</h1><p>Continue in the app to choose a new password.</p><p>Jatka sovelluksessa uuden salasanan valintaan.</p><p><a class="b" href="${target}">Open Picky / Avaa Picky</a></p>`,
        ),
      );
  }
}
