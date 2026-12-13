import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard.ts';
import { AuthGuard } from '../auth/auth.guard.ts';
import type { AuthenticatedRequest } from '../types.ts';
import { AdminService } from './admin.service.ts';

@Controller('admin')
@UseGuards(AuthGuard, AdminGuard)
export class AdminController {
  constructor(@Inject(AdminService) private readonly adminService: AdminService) {}

  @Get('overview')
  async getOverview() {
    return this.adminService.getDashboardOverview();
  }

  @Get('bookings')
  async getBookings() {
    const data = await this.adminService.getDashboardOverview();
    return { bookings: data.bookings };
  }

  @Get('users')
  async getUsers() {
    const data = await this.adminService.getDashboardOverview();
    return { users: data.users };
  }

  @Patch('bookings/:id/status')
  async updateBookingStatus(
    @Param('id') id: string,
    @Body() body: { status?: string }
  ) {
    const updated = await this.adminService.updateBookingStatus(id, body?.status ?? '');
    return { booking: updated };
  }

  @Patch('users/:id/role')
  async updateUserRole(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { role?: string }
  ) {
    const updated = await this.adminService.updateUserRole(
      id,
      body?.role ?? '',
      req.authUser!.id
    );
    return { user: updated };
  }
}
