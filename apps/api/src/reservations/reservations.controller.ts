import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthPlayer } from '../auth/auth.service.js';
import { CurrentPlayer } from '../auth/current-player.decorator.js';
import { SessionGuard } from '../auth/session.guard.js';
import { ParseIdPipe } from '../common/parse-id.pipe.js';
import { CreateReservationDto } from './dto/create-reservation.dto.js';
import {
  ReservationsService,
  type ReservationDetails,
  type Reserved,
} from './reservations.service.js';

@Controller()
@UseGuards(SessionGuard)
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  @Post('offers/:id/reservations')
  create(
    @Param('id', ParseIdPipe) offerId: number,
    @Body() { quantity }: CreateReservationDto,
    @CurrentPlayer() player: AuthPlayer,
  ): Promise<Reserved> {
    return this.reservations.reserve(player.id, offerId, quantity);
  }

  @Get('reservations/:id')
  get(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentPlayer() player: AuthPlayer,
  ): Promise<ReservationDetails> {
    return this.reservations.get(player.id, id);
  }
}
