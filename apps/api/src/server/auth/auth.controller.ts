import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Patch,
  Post,
  Query,
  Redirect,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { getGoogleAuthUrl } from '../../lib/google-auth.ts';
import { RateLimit } from '../common/rate-limit.guard.ts';
import type { AuthenticatedRequest } from '../types.ts';
import { AuthGuard } from './auth.guard.ts';
import { AuthService } from './auth.service.ts';

@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Post('register')
  @RateLimit(15, 60000)
  async register(
    @Body() body: { name?: string; email?: string; password?: string; phone?: string }
  ) {
    return this.authService.registerLocal(body ?? {});
  }

  @Post('login')
  @HttpCode(200)
  @RateLimit(20, 60000)
  async login(@Body() body: { email?: string; password?: string }) {
    return this.authService.loginLocal(body ?? {});
  }

  @Get('google')
  @Redirect()
  googleRedirect() {
    return { url: getGoogleAuthUrl() };
  }

  @Get('google/callback')
  @RateLimit(20, 60000)
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response,
  ) {
    const appUrl = process.env.APP_URL ?? 'http://localhost:3000';

    if (error || !code) {
      const msg = encodeURIComponent(error === 'access_denied' ? 'Google sign-in was cancelled.' : 'Google sign-in failed.');
      return res.send(popupHtml({ error: msg, appUrl }));
    }

    try {
      const { token, user } = await this.authService.syncGoogleUser(code);
      return res.send(popupHtml({ token, user: JSON.stringify(user), appUrl }));
    } catch {
      const msg = encodeURIComponent('Google sign-in failed. Please try again.');
      return res.send(popupHtml({ error: msg, appUrl }));
    }
  }

  @Get('me')
  @UseGuards(AuthGuard)
  getMe(@Req() req: AuthenticatedRequest) {
    return { user: req.authUser };
  }

  @Patch('profile')
  @UseGuards(AuthGuard)
  async updateProfile(
    @Req() req: AuthenticatedRequest,
    @Body() body: { name?: string; phone?: string | null }
  ) {
    const user = await this.authService.updateProfile(req.authUser!.id, body ?? {});
    return { user };
  }

  @Post('logout')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  logout(@Req() req: AuthenticatedRequest) {
    this.authService.revokeToken(req.authTokenJti, req.authTokenExp);
    return { success: true };
  }
}

function popupHtml({ token, user, error }: {
  token?: string;
  user?: string;
  error?: string;
  appUrl: string;
}): string {
  const script = token
    ? `localStorage.setItem('google-auth-result', JSON.stringify({ ok: true, token: ${JSON.stringify(token)}, user: ${user} }));`
    : `localStorage.setItem('google-auth-result', JSON.stringify({ ok: false, error: ${JSON.stringify(decodeURIComponent(error ?? 'Google sign-in failed.'))} }));`;

  return `<!DOCTYPE html><html><body><script>
    try { ${script} } catch(e) {}
    window.close();
  </script></body></html>`;
}
