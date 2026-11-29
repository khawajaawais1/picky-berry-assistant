import { ForbiddenException, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';
import {
  PRODUCTION_CONFIRMATION_HEADER,
  PRODUCTION_CONFIRMATION_PHRASE,
  PRODUCTION_CONFIRMATION_REQUIRED,
  ProductionConfirmationGuard,
} from './production-confirmation.guard';

function contextFor({
  method = 'POST',
  path = '/api/v1/admin/scores/recompute',
  body = {},
  header,
}: {
  method?: string;
  path?: string;
  body?: Record<string, unknown>;
  header?: string;
} = {}): ExecutionContext {
  const request = {
    method,
    path,
    body,
    headers: header ? { [PRODUCTION_CONFIRMATION_HEADER]: header } : {},
  } as unknown as Request;
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('ProductionConfirmationGuard', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const guard = new ProductionConfirmationGuard();

  afterEach(() => {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  });

  it('does not require confirmation outside production', () => {
    process.env.NODE_ENV = 'staging';
    expect(guard.canActivate(contextFor())).toBe(true);
  });

  it('does not require confirmation for a read in production', () => {
    process.env.NODE_ENV = 'production';
    expect(
      guard.canActivate(
        contextFor({ method: 'GET', path: '/api/v1/admin/overview' }),
      ),
    ).toBe(true);
  });

  it('rejects a production mutation without the typed confirmation', () => {
    process.env.NODE_ENV = 'production';
    let error: unknown;
    try {
      guard.canActivate(contextFor());
    } catch (cause) {
      error = cause;
    }

    expect(error).toBeInstanceOf(ForbiddenException);
    expect((error as ForbiddenException).getResponse()).toEqual({
      error: PRODUCTION_CONFIRMATION_REQUIRED,
      message: 'Production confirmation is required for this action.',
    });
  });

  it('rejects a wrong production confirmation value', () => {
    process.env.NODE_ENV = 'production';
    expect(() => guard.canActivate(contextFor({ header: 'staging' }))).toThrow(
      ForbiddenException,
    );
  });

  it('accepts the typed phrase for a production mutation', () => {
    process.env.NODE_ENV = 'production';
    expect(
      guard.canActivate(
        contextFor({
          header: ` ${PRODUCTION_CONFIRMATION_PHRASE.toUpperCase()} `,
        }),
      ),
    ).toBe(true);
  });

  it('leaves report restore available without a confirmation', () => {
    process.env.NODE_ENV = 'production';
    expect(
      guard.canActivate(
        contextFor({
          path: '/api/v1/admin/reports/00000000-0000-4000-8000-000000000001/verdict',
          body: { verdict: 'restore' },
        }),
      ),
    ).toBe(true);
  });
});
