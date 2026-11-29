import { DbService } from '../db/db.service';
import {
  PERSONAL_DATA_RETENTION_MONTHS,
  PrivacyJobsService,
} from './privacy-jobs.service';

describe('PrivacyJobsService', () => {
  function createService() {
    const query = jest.fn().mockResolvedValue({ rows: [] });
    const client = { query, release: jest.fn() };
    const database = {
      pool: { connect: jest.fn().mockResolvedValue(client) },
    } as unknown as DbService;

    return {
      service: new PrivacyJobsService(database),
      query,
      client,
    };
  }

  it('keeps the retention window at the ADR-055 value', () => {
    expect(PERSONAL_DATA_RETENTION_MONTHS).toBe(12);
  });

  it('purges visits, reports and photo metadata older than the retention window', async () => {
    const { service, query, client } = createService();

    await service.handle({});

    expect(query).toHaveBeenNthCalledWith(1, 'BEGIN');
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('DELETE FROM photos'),
      [PERSONAL_DATA_RETENTION_MONTHS],
    );
    expect(query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('DELETE FROM reports'),
      [PERSONAL_DATA_RETENTION_MONTHS],
    );
    expect(query).toHaveBeenNthCalledWith(
      4,
      expect.stringContaining('UPDATE reports SET visit_id = NULL'),
      [PERSONAL_DATA_RETENTION_MONTHS],
    );
    expect(query).toHaveBeenNthCalledWith(
      5,
      expect.stringContaining('DELETE FROM visits'),
      [PERSONAL_DATA_RETENTION_MONTHS],
    );
    expect(query).toHaveBeenNthCalledWith(6, 'COMMIT');
    expect(client.release).toHaveBeenCalled();
  });

  it('removes the per-account trust row for an account deletion', async () => {
    const { service, query } = createService();
    const userId = '00000000-0000-4000-8000-000000000001';

    await service.handle({ user_id: userId });

    expect(query).toHaveBeenCalledWith(
      'DELETE FROM user_trust WHERE user_id = $1',
      [userId],
    );
    expect(query).not.toHaveBeenCalledWith(
      expect.stringContaining('DELETE FROM reports'),
      expect.anything(),
    );
    expect(query).toHaveBeenCalledWith('COMMIT');
  });

  it('rolls the whole purge back when a delete fails', async () => {
    const { service, query, client } = createService();
    query.mockRejectedValueOnce(new Error('database unavailable'));

    await expect(service.handle({})).rejects.toThrow('database unavailable');

    expect(query).toHaveBeenCalledWith('ROLLBACK');
    expect(query).not.toHaveBeenCalledWith('COMMIT');
    expect(client.release).toHaveBeenCalled();
  });
});
