import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AdminController } from './admin/admin.controller.ts';
import { AdminService } from './admin/admin.service.ts';
import { AdminGuard } from './auth/admin.guard.ts';
import { AuthController } from './auth/auth.controller.ts';
import { AuthGuard } from './auth/auth.guard.ts';
import { AuthService } from './auth/auth.service.ts';
import { BookingsController } from './bookings/bookings.controller.ts';
import { BookingsService } from './bookings/bookings.service.ts';
import { RateLimitGuard } from './common/rate-limit.guard.ts';
import { FavoritesController } from './favorites/favorites.controller.ts';
import { FavoritesService } from './favorites/favorites.service.ts';
import { HealthController } from './health.controller.ts';
import { NotificationsController } from './notifications/notifications.controller.ts';
import { NotificationsService } from './notifications/notifications.service.ts';
import { ReviewsController } from './reviews/reviews.controller.ts';
import { ReviewsService } from './reviews/reviews.service.ts';
import { StaysController } from './stays/stays.controller.ts';
import { StaysService } from './stays/stays.service.ts';
import { AgentService } from './agent/agent.service.ts';
import { TelegramController } from './telegram/telegram.controller.ts';
import { TelegramService } from './telegram/telegram.service.ts';

@Module({
  controllers: [
    HealthController,
    AuthController,
    StaysController,
    BookingsController,
    FavoritesController,
    ReviewsController,
    AdminController,
    NotificationsController,
    TelegramController,
  ],
  providers: [
    AuthService,
    AuthGuard,
    AdminGuard,
    AdminService,
    StaysService,
    BookingsService,
    FavoritesService,
    ReviewsService,
    NotificationsService,
    AgentService,
    TelegramService,
    {
      provide: APP_GUARD,
      useClass: RateLimitGuard,
    },
  ],
})
export class AppModule {}
