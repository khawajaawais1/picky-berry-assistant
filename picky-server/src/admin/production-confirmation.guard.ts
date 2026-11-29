import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';

export const PRODUCTION_CONFIRMATION_HEADER = 'x-admin-production-confirmation';
export const PRODUCTION_CONFIRMATION_PHRASE = 'production';
export const PRODUCTION_CONFIRMATION_REQUIRED =
  'PRODUCTION_CONFIRMATION_REQUIRED';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const REPORT_VERDICT_PATH = /\/admin\/reports\/[^/]+\/verdict\/?$/;

/**
 * Production mutations need an explicit confirmation, not just the admin role.
 * The browser only sends this header after the operator types the phrase in the
 * production dialog, so a direct API call cannot silently bypass that step.
 *
 * Restoring a report is exempt: it widens visibility rather than removing it.
 */
@Injectable()
export class ProductionConfirmationGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (process.env.NODE_ENV !== 'production') return true;

    const request = context.switchToHttp().getRequest<Request>();
    if (!MUTATING_METHODS.has(request.method.toUpperCase())) return true;
    if (this.isReportRestore(request)) return true;

    const header = request.headers[PRODUCTION_CONFIRMATION_HEADER];
    const confirmation = Array.isArray(header) ? header[0] : header;
    if (
      typeof confirmation === 'string' &&
      confirmation.trim().toLowerCase() === PRODUCTION_CONFIRMATION_PHRASE
    ) {
      return true;
    }

    throw new ForbiddenException({
      error: PRODUCTION_CONFIRMATION_REQUIRED,
      message: 'Production confirmation is required for this action.',
    });
  }

  private isReportRestore(request: Request): boolean {
    const path = request.path.replace(/\/+$/, '');
    if (!REPORT_VERDICT_PATH.test(path)) return false;
    return (
      typeof request.body === 'object' &&
      request.body !== null &&
      (request.body as { verdict?: unknown }).verdict === 'restore'
    );
  }
}
