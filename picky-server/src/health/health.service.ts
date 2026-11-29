import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';

/** npm injects the package version for `npm start`/`npm test`; direct node starts fall back. */
export const API_VERSION =
  process.env.API_VERSION?.trim() ||
  process.env.npm_package_version?.trim() ||
  '1.0.0';

export interface HealthResponse {
  status: 'ok';
  db: 'ok';
  version: string;
}

@Injectable()
export class HealthService {
  constructor(private readonly database: DbService) {}

  async check(): Promise<HealthResponse> {
    await this.database.pool.query('SELECT 1');
    return { status: 'ok', db: 'ok', version: API_VERSION };
  }
}
