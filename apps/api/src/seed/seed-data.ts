import type { Category } from '../common/statuses.js';

export const SEED_PLAYERS = [
  { username: 'alice', password: 'alice-pass', displayName: 'Alice' },
  { username: 'bob', password: 'bob-pass', displayName: 'Bob' },
  {
    username: 'admin',
    password: 'admin-pass',
    displayName: 'Store Admin',
    isAdmin: true,
  },
];

export const SEED_GAMES = ['Starfall Arena', 'Pixel Legends'] as const;

const NAMES: Record<
  (typeof SEED_GAMES)[number],
  Record<Category, string[]>
> = {
  'Starfall Arena': {
    currency_pack: [
      'Stardust Pouch',
      'Stardust Satchel',
      'Stardust Crate',
      'Stardust Vault',
      'Nova Credits 500',
      'Nova Credits 1200',
      'Nova Credits 2500',
    ],
    skin: [
      'Comet Rider Skin',
      'Nebula Warden Skin',
      'Void Stalker Skin',
      'Solar Knight Skin',
      'Lunar Fox Skin',
      'Quasar Pilot Skin',
      'Meteor Brawler Skin',
    ],
    bundle: [
      'Rookie Launch Bundle',
      'Orbital Strike Bundle',
      'Deep Space Bundle',
      'Galactic Founder Bundle',
      'Eclipse Season Bundle',
      'Supernova Bundle',
    ],
  },
  'Pixel Legends': {
    currency_pack: [
      'Copper Coin Stack',
      'Silver Coin Chest',
      'Gold Coin Hoard',
      'Gem Handful',
      'Gem Barrel',
      'Gem Treasury',
      'Royal Mint Pack',
    ],
    skin: [
      'Dragon Tamer Skin',
      'Frost Mage Skin',
      'Shadow Rogue Skin',
      'Ember Paladin Skin',
      'Forest Druid Skin',
      'Clockwork Archer Skin',
      'Crystal Golem Skin',
    ],
    bundle: [
      'Adventurer Starter Bundle',
      'Dungeon Delver Bundle',
      'Castle Siege Bundle',
      'Mythic Relic Bundle',
      'Harvest Festival Bundle',
      'Legend Champion Bundle',
    ],
  },
};

const MINUTE = 1;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Opening time of upcoming drops, in minutes after seeding. The first two open
 * soon enough to be watched during a demo.
 */
const UPCOMING = [
  2 * MINUTE,
  5 * MINUTE,
  30 * MINUTE,
  1 * HOUR,
  2 * HOUR,
  4 * HOUR,
  8 * HOUR,
  12 * HOUR,
  DAY,
  DAY + 4 * HOUR,
  DAY + 8 * HOUR,
  2 * DAY,
  2 * DAY + 6 * HOUR,
  2 * DAY + 12 * HOUR,
  3 * DAY,
  3 * DAY + 6 * HOUR,
];

// Live offers with a special stock, handy for demos: sell-out and contention.
const STOCK: Record<string, number> = {
  'Nebula Warden Skin': 3,
  'Mythic Relic Bundle': 3,
  'Deep Space Bundle': 20,
};

// Live offers with a per-player limit.
const MAX_PER_PLAYER: Record<string, number> = {
  'Comet Rider Skin': 2,
  'Dragon Tamer Skin': 2,
};

const PRICES: Record<Category, number[]> = {
  currency_pack: [99, 199, 499, 999, 1499, 1999, 2999],
  skin: [299, 499, 799, 999, 1299, 1499, 1999],
  bundle: [999, 1499, 1999, 2999, 3999, 4999],
};

export interface SeedOffer {
  game: (typeof SEED_GAMES)[number];
  name: string;
  category: Category;
  priceCents: number;
  opensAt: Date;
  stock: number;
  maxPerPlayer: number | null;
}

/** 40 offers, 20 per game: 24 already live and 16 upcoming. */
export function buildSeedOffers(now: Date): SeedOffer[] {
  const catalog = SEED_GAMES.map((game) =>
    (Object.keys(NAMES[game]) as Category[]).flatMap((category) =>
      NAMES[game][category].map((name, i) => ({
        game,
        name,
        category,
        priceCents: PRICES[category][i],
      })),
    ),
  );
  // Interleave the games so both have live and upcoming drops.
  const offers = catalog[0].flatMap((offer, i) => [offer, catalog[1][i]]);

  let upcoming = 0;
  return offers.map((offer, i) => {
    // Two of every five open later (16 of 40); the rest opened 2h, 4h, ... ago.
    const minutes = i % 5 >= 3 ? UPCOMING[upcoming++] : -((i + 1) * 2 * HOUR);
    return {
      ...offer,
      opensAt: new Date(now.getTime() + minutes * 60_000),
      stock: STOCK[offer.name] ?? 10 + ((i * 7) % 91),
      maxPerPlayer: MAX_PER_PLAYER[offer.name] ?? null,
    };
  });
}
