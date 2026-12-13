import { Controller, Get, Inject, Patch, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.ts';
import type { AuthenticatedRequest } from '../types.ts';
import { NotificationsService } from './notifications.service.ts';

@Controller('notifications')
@UseGuards(AuthGuard)
export class NotificationsController {
  constructor(
    @Inject(NotificationsService) private readonly notificationsService: NotificationsService
  ) {}

  @Get()
  async list(@Req() req: AuthenticatedRequest) {
    const items = await this.notificationsService.listForUser(req.authUser!.id);
    return { notifications: items };
  }

  @Patch('read-all')
  async markAllRead(@Req() req: AuthenticatedRequest) {
    await this.notificationsService.markAllRead(req.authUser!.id);
    return { ok: true };
  }
}
