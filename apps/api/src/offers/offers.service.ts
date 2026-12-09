import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../clock/clock.js';
import type { Category } from '../common/statuses.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ListOffersQuery } from './dto/list-offers.query.js';

export interface GameView {
  id: number;
  name: string;
}

export interface OfferView {
  id: number;
  name: string;
  game: GameView;
  category: Category;
  priceCents: number;
  opensAt: Date;
  stock: number;
  /** Units that can be reserved right now. */
  available: number;
  /** Most units one player can hold or own; null means no limit. */
  maxPerPlayer: number | null;
}

/** LIKE reads % and _ as wildcards; a search for them means the characters. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

export interface OfferList {
  /** Countdowns are computed against this, not the browser clock. */
  serverTime: Date;
  offers: OfferView[];
}

@Injectable()
export class OffersService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async list(query: ListOffersQuery): Promise<OfferList> {
    const now = this.clock.now();
    const rows = await this.prisma.offer.findMany({
      where: {
        name: query.q
          ? { contains: escapeLike(query.q), mode: 'insensitive' }
          : undefined,
        gameId: query.gameId,
        category: query.category,
        opensAt: { gte: query.opensFrom, lte: query.opensTo },
        AND: query.liveOnly ? { opensAt: { lte: now } } : undefined,
      },
      include: { game: true },
      orderBy: [{ opensAt: 'asc' }, { name: 'asc' }],
    });

    const offers = rows.map((offer) => ({
      id: offer.id,
      name: offer.name,
      game: { id: offer.game.id, name: offer.game.name },
      category: offer.category as Category,
      priceCents: offer.priceCents,
      opensAt: offer.opensAt,
      stock: offer.stock,
      available: offer.stock - offer.sold - offer.reserved,
      maxPerPlayer: offer.maxPerPlayer,
    }));

    return {
      serverTime: now,
      // SHORTCUT: sold-out drops are filtered in memory (about 40 offers); move
      // into SQL (stock - sold - reserved > 0) if the list gets paginated.
      offers: query.liveOnly
        ? offers.filter((offer) => offer.available > 0)
        : offers,
    };
  }

  games(): Promise<GameView[]> {
    return this.prisma.game.findMany({ orderBy: { name: 'asc' } });
  }
}
