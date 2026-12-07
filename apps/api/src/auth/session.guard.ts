import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService, type AuthPlayer } from './auth.service.js';
import { SESSION_COOKIE } from './session-token.js';

export type AuthenticatedRequest = Request & { player?: AuthPlayer };

/** The session cookie is the only thing that says who is asking. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token: unknown = request.cookies?.[SESSION_COOKIE];
    const player =
      typeof token === 'string' ? await this.auth.playerForToken(token) : null;
    if (!player) throw new UnauthorizedException('Please log in');

    request.player = player;
    return true;
  }
}
