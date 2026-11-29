import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InternalJobsController } from './internal-jobs.controller';
import { JobsService } from './jobs.service';
import { JobsRunnerService } from './jobs-runner.service';

describe('InternalJobsController', () => {
  function createController() {
    const jobs = { enqueue: jest.fn().mockResolvedValue(undefined) };
    const runner = {
      run: jest.fn().mockResolvedValue({
        ran: 2,
        failed: 0,
        remaining: 0,
        errors: [],
      }),
    };
    const config = {
      get: (key: string, fallback?: unknown) =>
        key === 'CRON_SECRET' ? 'cron-secret' : fallback,
    };
    const controller = new InternalJobsController(
      jobs as unknown as JobsService,
      runner as unknown as JobsRunnerService,
      config as unknown as ConfigService,
    );

    return { controller, jobs, runner };
  }

  it('queues the daily score pass and retention purge before draining jobs', async () => {
    const { controller, jobs, runner } = createController();

    await controller.cron('Bearer cron-secret');

    expect(jobs.enqueue).toHaveBeenNthCalledWith(
      1,
      'score_zones_daily',
      expect.anything(),
      expect.stringMatching(/^daily:\d{4}-\d{2}-\d{2}:0$/),
    );
    const calls = jobs.enqueue.mock.calls as Array<
      [string, { date: string; offset: number }, string]
    >;
    const scorePayload = calls[0][1];
    expect(scorePayload.offset).toBe(0);
    expect(scorePayload.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(jobs.enqueue).toHaveBeenNthCalledWith(
      2,
      'purge_personal_data',
      {},
      expect.stringMatching(/^purge:retention:\d{4}-\d{2}-\d{2}$/),
    );
    expect(runner.run).toHaveBeenCalledTimes(1);
  });

  it('refuses a cron request with the wrong bearer token', async () => {
    const { controller, jobs } = createController();

    await expect(controller.cron('Bearer wrong')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(jobs.enqueue).not.toHaveBeenCalled();
  });
});
