import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthPlayer } from './auth.service.js';
import type { AuthenticatedRequest } from './session.guard.js';

/** The logged-in player; only on routes behind SessionGuard. */
export const CurrentPlayer = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthPlayer =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().player!,
);
