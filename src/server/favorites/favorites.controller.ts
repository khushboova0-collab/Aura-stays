import {
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.ts';
import type { AuthenticatedRequest } from '../types.ts';
import { FavoritesService } from './favorites.service.ts';

@Controller('favorites')
@UseGuards(AuthGuard)
export class FavoritesController {
  constructor(
    @Inject(FavoritesService) private readonly favoritesService: FavoritesService
  ) {}

  @Get()
  async list(@Req() req: AuthenticatedRequest) {
    const stayIds = await this.favoritesService.listStayIds(req.authUser!.id);
    return { stayIds };
  }

  @Post(':stayId/toggle')
  async toggle(@Req() req: AuthenticatedRequest, @Param('stayId') stayId: string) {
    return this.favoritesService.toggleStay(req.authUser!.id, stayId);
  }
}
