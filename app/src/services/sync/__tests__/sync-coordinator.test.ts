import { createSyncCoordinator } from '../sync-coordinator';

/** A promise the test settles by hand, to hold a task mid-pass. */
function deferred() {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('the sync coordinator', () => {
  it('sends visits before photos and photos before reports, whatever order they registered in', async () => {
    const sync = createSyncCoordinator();
    const sent: string[] = [];
    sync.register('reports', async () => {
      sent.push('reports');
    });
    sync.register('photos', async () => {
      sent.push('photos');
    });
    sync.register('visits', async () => {
      sent.push('visits');
    });

    await sync.sync();

    expect(sent).toEqual(['visits', 'photos', 'reports']);
  });

  it('still sends the later queues when one fails, and names the one that failed', async () => {
    const sync = createSyncCoordinator();
    const reports = jest.fn(async () => {});
    sync.register('photos', async () => {
      throw new Error('storage unreadable');
    });
    sync.register('reports', reports);

    const pass = await sync.sync();

    expect(reports).toHaveBeenCalledTimes(1);
    expect(pass.failed).toEqual(['photos']);
  });

  it('never runs two passes at once, and runs one more pass for the requests made during one', async () => {
    const sync = createSyncCoordinator();
    const held = deferred();
    let running = 0;
    let overlapped = false;
    const visits = jest.fn(async () => {
      running += 1;
      if (running > 1) overlapped = true;
      if (visits.mock.calls.length === 1) await held.promise;
      running -= 1;
    });
    sync.register('visits', visits);

    const first = sync.sync();
    const second = sync.sync();
    const third = sync.sync();
    held.resolve();
    await Promise.all([first, second, third]);

    expect(overlapped).toBe(false);
    expect(visits).toHaveBeenCalledTimes(2);
  });

  it('stops sending a queue once its registration is removed', async () => {
    const sync = createSyncCoordinator();
    const visits = jest.fn(async () => {});
    const unregister = sync.register('visits', visits);

    unregister();
    await sync.sync();

    expect(visits).not.toHaveBeenCalled();
  });

  it('keeps the newer registration when an older one for the same queue is removed', async () => {
    const sync = createSyncCoordinator();
    const older = jest.fn(async () => {});
    const newer = jest.fn(async () => {});
    const unregisterOlder = sync.register('visits', older);
    sync.register('visits', newer);

    unregisterOlder();
    await sync.sync();

    expect(older).not.toHaveBeenCalled();
    expect(newer).toHaveBeenCalledTimes(1);
  });

  it('remembers when the last pass finished and which queues failed in it', async () => {
    const sync = createSyncCoordinator({ now: () => new Date('2026-08-28T10:55:00.000Z') });
    sync.register('photos', async () => {
      throw new Error('storage unreadable');
    });

    expect(sync.lastPass()).toBeNull();
    await sync.sync();

    expect(sync.lastPass()).toEqual({
      failed: ['photos'],
      finishedAt: '2026-08-28T10:55:00.000Z',
    });
  });

  it('tells a listener about every pass until it stops listening', async () => {
    const sync = createSyncCoordinator({ now: () => new Date('2026-08-28T10:55:00.000Z') });
    const heard = jest.fn();
    const stop = sync.subscribe(heard);

    await sync.sync();
    stop();
    await sync.sync();

    expect(heard).toHaveBeenCalledTimes(1);
    expect(heard).toHaveBeenCalledWith({ failed: [], finishedAt: '2026-08-28T10:55:00.000Z' });
  });
});
