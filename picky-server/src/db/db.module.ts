import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import { DB_SERVICE } from './db.constants';
import { DbService } from './db.service';

export function createPool(config: ConfigService): Pool {
  const pool = new Pool({
    connectionString: config.getOrThrow<string>('DATABASE_URL'),
    max: config.get<number>('DB_POOL_MAX', 10),
    idleTimeoutMillis: 30_000,
    // A connection that never opens fails the request in seconds instead of hanging it.
    connectionTimeoutMillis: 10_000,
    // The hosted pooler drops quiet connections; keep-alive makes a dead one surface early.
    keepAlive: true,
    ssl:
      config.get<string>('DB_SSL') === 'disable'
        ? false
        : { rejectUnauthorized: false },
    options: '-c search_path=public,extensions',
  });

  // An error on an idle client (the pooler closed it) has no request to belong to. With no
  // listener it is an uncaught exception that takes the instance down; with one, the pool
  // discards the client and the next query opens a fresh connection.
  pool.on('error', (error) => {
    new Logger('Database').warn(
      `Idle database client dropped: ${error.message}`,
    );
  });

  return pool;
}

@Global()
@Module({
  providers: [
    {
      provide: DB_SERVICE,
      inject: [ConfigService],
      useFactory: createPool,
    },
    DbService,
  ],
  exports: [DbService],
})
export class DbModule {}
