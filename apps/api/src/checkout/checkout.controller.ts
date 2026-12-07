import {
  Controller,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthPlayer } from '../auth/auth.service.js';
import { CurrentPlayer } from '../auth/current-player.decorator.js';
import { SessionGuard } from '../auth/session.guard.js';
import { CheckoutService } from './checkout.service.js';

@Controller('reservations')
@UseGuards(SessionGuard)
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  @Post(':id/checkout')
  @HttpCode(200)
  start(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentPlayer() player: AuthPlayer,
  ): Promise<{ payUrl: string }> {
    return this.checkout.checkout(player.id, id);
  }
}
