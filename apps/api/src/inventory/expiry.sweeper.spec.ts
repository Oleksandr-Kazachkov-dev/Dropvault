import { Logger } from '@nestjs/common';
import { config } from '../config.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ExpirySweeper } from './expiry.sweeper.js';
import type { InventoryService } from './inventory.service.js';

describe('ExpirySweeper', () => {
  const interval = config.sweepIntervalMs;
  const expireDue = vi.fn();
  let sweeper: ExpirySweeper;

  beforeEach(() => {
    vi.useFakeTimers();
    expireDue.mockReset().mockResolvedValue(0);
    sweeper = new ExpirySweeper(
      { expireDue } as unknown as InventoryService,
      {} as PrismaService,
      { now: () => new Date(0) },
    );
    sweeper.onApplicationBootstrap();
  });

  afterEach(() => {
    sweeper.onModuleDestroy();
    vi.useRealTimers();
  });

  it('releases due holds every interval until shutdown', async () => {
    await vi.advanceTimersByTimeAsync(interval * 3);
    sweeper.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(interval * 3);

    expect(expireDue).toHaveBeenCalledTimes(3);
  });

  it('does not start a sweep while the previous one is still running', async () => {
    expireDue.mockReturnValue(new Promise(() => {}));

    await vi.advanceTimersByTimeAsync(interval * 3);

    expect(expireDue).toHaveBeenCalledTimes(1);
  });

  it('logs a failed run and keeps sweeping', async () => {
    const logged = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {});
    expireDue.mockRejectedValueOnce(new Error('database is away'));

    await vi.advanceTimersByTimeAsync(interval * 2);

    expect(expireDue).toHaveBeenCalledTimes(2);
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
  });
});
