import { Controller, Get, Query } from '@nestjs/common';
import { ListOffersQuery } from './dto/list-offers.query.js';
import {
  OffersService,
  type GameView,
  type OfferList,
} from './offers.service.js';

@Controller()
export class OffersController {
  constructor(private readonly offers: OffersService) {}

  @Get('offers')
  list(@Query() query: ListOffersQuery): Promise<OfferList> {
    return this.offers.list(query);
  }

  @Get('games')
  games(): Promise<GameView[]> {
    return this.offers.games();
  }
}
