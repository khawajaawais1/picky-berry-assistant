import { describe, expect, it } from 'vitest';
import { describeApiSkew, isMigrationBehind } from '../apiSkew';

const OPTIONS = {
  environment: 'production' as const,
  expected: '0018_audit_query_indexes',
};

describe('isMigrationBehind', () => {
  it('is behind only when the database is older than the expected migration', () => {
    expect(isMigrationBehind('0015_analytics', '0018_audit_query_indexes')).toBe(
      true,
    );
    expect(isMigrationBehind('0017_ops_alerts', '0018_audit_query_indexes')).toBe(
      true,
    );
  });

  it('treats equal and newer migrations as current', () => {
    expect(
      isMigrationBehind('0018_audit_query_indexes', '0018_audit_query_indexes'),
    ).toBe(false);
    expect(isMigrationBehind('0019_next_migration', '0018_audit_query_indexes')).toBe(
      false,
    );
  });

  it('treats no applied migration as behind', () => {
    expect(isMigrationBehind(null, '0018_audit_query_indexes')).toBe(true);
  });
});

describe('describeApiSkew', () => {
  it('stays quiet locally and when health has not loaded', () => {
    expect(
      describeApiSkew(
        { build_sha: 'b'.repeat(40) },
        { ...OPTIONS, environment: 'local' },
      ),
    ).toEqual({ skewed: false, messages: [] });
    expect(describeApiSkew(null, OPTIONS)).toEqual({
      skewed: false,
      messages: [],
    });
  });

  it('stays quiet when the API is current, even from a different build', () => {
    expect(
      describeApiSkew(
        {
          build_sha: 'c'.repeat(40),
          migrations: {
            installed: true,
            applied: 18,
            latest: '0018_audit_query_indexes',
          },
        },
        OPTIONS,
      ),
    ).toEqual({ skewed: false, messages: [] });
  });

  it('does not warn when the database is ahead of the console', () => {
    expect(
      describeApiSkew(
        {
          build_sha: 'c'.repeat(40),
          migrations: {
            installed: true,
            applied: 19,
            latest: '0019_next_migration',
          },
        },
        OPTIONS,
      ),
    ).toEqual({ skewed: false, messages: [] });
  });

  it('flags an API that does not report a build', () => {
    const skew = describeApiSkew(
      {
        build_sha: null,
        migrations: {
          installed: true,
          applied: 18,
          latest: '0018_audit_query_indexes',
        },
      },
      OPTIONS,
    );

    expect(skew.skewed).toBe(true);
    expect(skew.messages.join(' ')).toMatch(/does not report its build SHA/);
  });

  it('flags a database behind the expected migration', () => {
    const skew = describeApiSkew(
      {
        build_sha: 'c'.repeat(40),
        migrations: { installed: true, applied: 15, latest: '0015_analytics' },
      },
      OPTIONS,
    );

    expect(skew.skewed).toBe(true);
    expect(skew.messages.join(' ')).toMatch(
      /at 0015_analytics, but this build expects 0018_audit_query_indexes/,
    );
  });

  it('flags a database without a migration ledger', () => {
    const skew = describeApiSkew(
      {
        build_sha: 'c'.repeat(40),
        migrations: { installed: false, applied: 0, latest: null },
      },
      OPTIONS,
    );

    expect(skew.skewed).toBe(true);
    expect(skew.messages.join(' ')).toMatch(/no migration ledger/);
  });

  it('flags an API that reports no migration state', () => {
    const skew = describeApiSkew({ build_sha: 'c'.repeat(40) }, OPTIONS);

    expect(skew.skewed).toBe(true);
    expect(skew.messages.join(' ')).toMatch(/does not report applied migrations/);
  });
});
