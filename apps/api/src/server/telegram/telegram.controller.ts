import { Controller, Post, Req, Res, Headers, HttpCode } from '@nestjs/common';
import type { Request, Response } from 'express';
import { TelegramService } from './telegram.service.ts';

@Controller('api/telegram')
export class TelegramController {
  constructor(private readonly telegramService: TelegramService) {}

  /**
   * Telegram sends all updates to this endpoint in webhook mode.
   * The secret token header is verified inside grammy's webhookCallback.
   */
  @Post('webhook')
  @HttpCode(200)
  async handleWebhook(
    @Req() req: Request,
    @Res() res: Response,
    @Headers('x-telegram-bot-api-secret-token') _secret: string,
  ) {
    const handler = this.telegramService.getWebhookHandler();
    if (!handler) {
      res.sendStatus(404);
      return;
    }
    return handler(req, res, () => {});
  }
}
