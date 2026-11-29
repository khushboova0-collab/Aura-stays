import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard.ts';
import type { AuthenticatedRequest } from '../types.ts';
import { BookingsService, type CreateBookingPayload } from './bookings.service.ts';

function resolveRequestOrigin(req: AuthenticatedRequest): string {
  const proto =
    (typeof req.headers['x-forwarded-proto'] === 'string'
      ? req.headers['x-forwarded-proto'].split(',')[0].trim()
      : '') || req.protocol || 'http';
  const host =
    (typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : '') ||
    req.get('host') ||
    '';
  return host ? `${proto}://${host}` : '';
}

@Controller('bookings')
@UseGuards(AuthGuard)
export class BookingsController {
  constructor(
    @Inject(BookingsService) private readonly bookingsService: BookingsService
  ) {}

  @Get()
  async getBookings(@Req() req: AuthenticatedRequest) {
    const items = await this.bookingsService.listForUser(req.authUser!.id);
    return { bookings: items };
  }

  @Post()
  async createBooking(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateBookingPayload
  ) {
    const booking = await this.bookingsService.createForUser(
      {
        id: req.authUser!.id,
        email: req.authUser!.email,
        name: req.authUser!.name,
        phone: req.authUser!.phone,
      },
      body ?? {}
    );
    return { booking, emailConfirmation: booking.emailConfirmation };
  }

  @Post(':id/checkout')
  @HttpCode(200)
  async checkoutBooking(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { channel?: string; phone?: string }
  ) {
    return this.bookingsService.checkoutAndSendFeedback(
      {
        id: req.authUser!.id,
        email: req.authUser!.email,
        name: req.authUser!.name,
        phone: req.authUser!.phone,
      },
      id,
      {
        channel: body?.channel,
        phone: body?.phone,
        markCompleted: true,
      },
      resolveRequestOrigin(req)
    );
  }

  @Post(':id/feedback-invite')
  @HttpCode(200)
  async sendFeedbackInvite(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { channel?: string; phone?: string }
  ) {
    return this.bookingsService.checkoutAndSendFeedback(
      {
        id: req.authUser!.id,
        email: req.authUser!.email,
        name: req.authUser!.name,
        phone: req.authUser!.phone,
      },
      id,
      {
        channel: body?.channel,
        phone: body?.phone,
        markCompleted: false,
      },
      resolveRequestOrigin(req)
    );
  }

  @Post(':id/feedback')
  @HttpCode(200)
  async submitFeedback(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { rating?: number; comment?: string; channel?: string }
  ) {
    return this.bookingsService.submitFeedback(
      {
        id: req.authUser!.id,
        email: req.authUser!.email,
        name: req.authUser!.name,
        phone: req.authUser!.phone,
      },
      id,
      body ?? {}
    );
  }

  @Patch(':id/cancel')
  async cancelBooking(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string
  ) {
    const booking = await this.bookingsService.cancelForUser(req.authUser!.id, id);
    return { booking };
  }
}
