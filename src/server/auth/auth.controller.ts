import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Patch,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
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

  @Post('google')
  @HttpCode(200)
  @RateLimit(20, 60000)
  async googleSignIn(
    @Req() req: AuthenticatedRequest,
    @Body() body: { idToken?: string }
  ) {
    const headerToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice('Bearer '.length).trim()
      : undefined;
    const token = body?.idToken || headerToken;
    if (!token) {
      throw new UnauthorizedException('Missing Google ID token.');
    }
    return this.authService.syncFirebaseUser(token);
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
