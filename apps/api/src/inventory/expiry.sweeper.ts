import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { CLOCK, type Clock } from '../clock/clock.js';
import { config } from '../config.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { InventoryService } from './inventory.service.js';

/**
 * Returns unpaid units to the shop in the background. Reserving also expires due
 * holds of that offer first, so stock is correct even between two runs.
 */
@Injectable()
export class ExpirySweeper implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ExpirySweeper.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly inventory: InventoryService,
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  onApplicationBootstrap(): void {
    if (config.sweepIntervalMs === 0) return;
    this.timer = setInterval(() => void this.tick(), config.sweepIntervalMs);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /** Releases every hold that is due now. */
  sweep(): Promise<number> {
    return this.inventory.expireDue(this.prisma, this.clock.now());
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.sweep();
    } catch (error) {
      this.logger.error('Releasing expired reservations failed', error);
    } finally {
      this.running = false;
    }
  }
}
