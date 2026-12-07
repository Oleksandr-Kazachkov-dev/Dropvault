import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { CLOCK, type Clock } from '../clock/clock.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { hashPassword, verifyPassword } from './password.js';
import {
  hashSessionToken,
  newSessionToken,
  SESSION_TTL_MS,
} from './session-token.js';

export interface AuthPlayer {
  id: number;
  username: string;
  displayName: string;
  isAdmin: boolean;
}

// Verified against when the username is unknown, so both failures take as long.
const unknownPlayerHash = hashPassword('no-such-player');

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async login(
    username: string,
    password: string,
  ): Promise<{ token: string; player: AuthPlayer }> {
    const player = await this.prisma.player.findUnique({ where: { username } });
    const valid = await verifyPassword(
      password,
      player?.passwordHash ?? (await unknownPlayerHash),
    );
    if (!player || !valid) {
      throw new UnauthorizedException('Wrong username or password');
    }

    const token = newSessionToken();
    await this.prisma.session.create({
      data: {
        tokenHash: hashSessionToken(token),
        playerId: player.id,
        expiresAt: new Date(this.clock.now().getTime() + SESSION_TTL_MS),
      },
    });
    return { token, player: toAuthPlayer(player) };
  }

  async playerForToken(token: string): Promise<AuthPlayer | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashSessionToken(token) },
      include: { player: true },
    });
    if (!session || session.expiresAt <= this.clock.now()) return null;
    return toAuthPlayer(session.player);
  }

  async logout(token: string): Promise<void> {
    await this.prisma.session.deleteMany({
      where: { tokenHash: hashSessionToken(token) },
    });
  }
}

function toAuthPlayer({
  id,
  username,
  displayName,
  isAdmin,
}: AuthPlayer): AuthPlayer {
  return { id, username, displayName, isAdmin };
}
