import { Controller, Get, UseGuards } from '@nestjs/common';
import type { AuthPlayer } from '../auth/auth.service.js';
import { CurrentPlayer } from '../auth/current-player.decorator.js';
import { SessionGuard } from '../auth/session.guard.js';
import { PurchasesService, type Purchase } from './purchases.service.js';

@Controller('me')
@UseGuards(SessionGuard)
export class PurchasesController {
  constructor(private readonly purchases: PurchasesService) {}

  @Get('purchases')
  list(@CurrentPlayer() player: AuthPlayer): Promise<Purchase[]> {
    return this.purchases.forPlayer(player.id);
  }
}
