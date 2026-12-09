import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnsupportedMediaTypeException,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthService, type AuthPlayer } from './auth.service.js';
import { CurrentPlayer } from './current-player.decorator.js';
import { LoginDto } from './dto/login.dto.js';
import { SESSION_COOKIE, SESSION_TTL_MS } from './session-token.js';
import { SessionGuard, type AuthenticatedRequest } from './session.guard.js';

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  path: '/',
} as const;

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @HttpCode(200)
  async login(
    @Req() request: Request,
    @Body() { username, password }: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthPlayer> {
    // A form on another site can post urlencoded or text/plain with no
    // preflight; JSON from another origin cannot. Anything else could log a
    // visitor in to someone else's account.
    if (!request.is('application/json')) {
      throw new UnsupportedMediaTypeException('Send the login as JSON');
    }
    const { token, player } = await this.auth.login(username, password);
    response.cookie(SESSION_COOKIE, token, {
      ...COOKIE_OPTIONS,
      maxAge: SESSION_TTL_MS,
    });
    return player;
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(SessionGuard)
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(request.cookies[SESSION_COOKIE] as string);
    response.clearCookie(SESSION_COOKIE, COOKIE_OPTIONS);
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@CurrentPlayer() player: AuthPlayer): AuthPlayer {
    return player;
  }
}
