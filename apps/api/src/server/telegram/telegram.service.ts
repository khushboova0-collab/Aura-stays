import { Injectable, Inject, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Bot, webhookCallback } from 'grammy';
import type { RequestHandler } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { telegramSessions, users } from '../../db/schema.ts';
import { clearHistory } from '../agent/agent.memory.ts';
import { AgentService } from '../agent/agent.service.ts';

@Injectable()
export class TelegramService implements OnModuleInit, OnModuleDestroy {
  private bot!: Bot;
  private webhookHandler!: RequestHandler;

  constructor(@Inject(AgentService) private readonly agentService: AgentService) {}

  onModuleInit() {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) {
      console.warn('[Telegram] TELEGRAM_BOT_TOKEN not set — bot disabled.');
      return;
    }

    this.bot = new Bot(token);
    this.registerCommands();

    const mode = process.env.TELEGRAM_MODE ?? 'polling';
    if (mode === 'webhook') {
      const secret = process.env.TELEGRAM_WEBHOOK_SECRET ?? '';
      this.webhookHandler = webhookCallback(this.bot, 'express', { secretToken: secret });
      console.log('[Telegram] Webhook mode active.');
    } else {
      this.bot.start().catch((err) => console.error('[Telegram] Polling error:', err));
      console.log('[Telegram] Polling mode active.');
    }
  }

  async onModuleDestroy() {
    if (this.bot) await this.bot.stop();
  }

  getWebhookHandler(): RequestHandler {
    return this.webhookHandler;
  }

  // ── Commands ─────────────────────────────────────────────────────────────

  private registerCommands() {
    this.bot.command('start', async (ctx) => {
      await ctx.reply(
        `Welcome to *Aura Stays* ✨\n\n` +
        `I can help you search stays, check bookings, and more.\n\n` +
        `*First, link your account:*\n` +
        `\`/link your@email.com\`\n\n` +
        `Once linked, just chat naturally!`,
        { parse_mode: 'Markdown' }
      );
    });

    this.bot.command('help', async (ctx) => {
      await ctx.reply(
        `*What I can do:*\n\n` +
        `• Search stays — _"show stays in Kyoto"_\n` +
        `• Check bookings — _"my bookings"_\n` +
        `• Cancel — _"cancel booking 42"_\n\n` +
        `*Commands:*\n` +
        `/link email — link your Aura Stays account\n` +
        `/unlink — disconnect your account\n` +
        `/clear — clear conversation history\n` +
        `/status — check if your account is linked`,
        { parse_mode: 'Markdown' }
      );
    });

    this.bot.command('link', async (ctx) => {
      const email = ctx.match?.trim().toLowerCase();
      if (!email || !email.includes('@')) {
        await ctx.reply('Usage: `/link your@email.com`', { parse_mode: 'Markdown' });
        return;
      }

      const userRows = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (!userRows[0]) {
        await ctx.reply(
          `No account found for *${email}*.\nPlease register at Aura Stays first.`,
          { parse_mode: 'Markdown' }
        );
        return;
      }

      const telegramUserId = String(ctx.from!.id);
      await db
        .insert(telegramSessions)
        .values({
          telegramUserId,
          telegramUsername: ctx.from?.username ?? null,
          userId: userRows[0].id,
        })
        .onConflictDoUpdate({
          target: telegramSessions.telegramUserId,
          set: { userId: userRows[0].id, telegramUsername: ctx.from?.username ?? null },
        });

      await ctx.reply(
        `Linked! Welcome, *${userRows[0].name}* 👋\n\nYou can now chat with the assistant.`,
        { parse_mode: 'Markdown' }
      );
    });

    this.bot.command('unlink', async (ctx) => {
      const telegramUserId = String(ctx.from!.id);
      await db.delete(telegramSessions).where(eq(telegramSessions.telegramUserId, telegramUserId));
      await clearHistory(telegramUserId);
      await ctx.reply('Account unlinked. Use `/link email` to reconnect.', { parse_mode: 'Markdown' });
    });

    this.bot.command('clear', async (ctx) => {
      await clearHistory(String(ctx.from!.id));
      await ctx.reply('Conversation cleared. Fresh start! 🧹');
    });

    this.bot.command('status', async (ctx) => {
      const telegramUserId = String(ctx.from!.id);
      const session = await this.getSession(telegramUserId);
      if (!session) {
        await ctx.reply('Not linked. Use `/link your@email.com` to connect.', { parse_mode: 'Markdown' });
        return;
      }
      const userRows = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
      const user = userRows[0];
      await ctx.reply(
        `*Linked account:*\n${user?.name} (${user?.email})\nRole: ${user?.role}`,
        { parse_mode: 'Markdown' }
      );
    });

    // All non-command messages → agent
    this.bot.on('message:text', async (ctx) => {
      const telegramUserId = String(ctx.from!.id);
      const session = await this.getSession(telegramUserId);

      if (!session) {
        await ctx.reply(
          'Please link your account first:\n`/link your@email.com`',
          { parse_mode: 'Markdown' }
        );
        return;
      }

      const userRows = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
      const user = userRows[0];
      if (!user) {
        await ctx.reply('Account not found. Please `/unlink` and link again.', { parse_mode: 'Markdown' });
        return;
      }

      // Show typing indicator
      await ctx.replyWithChatAction('typing');

      try {
        const reply = await this.agentService.run({
          telegramUserId,
          userMessage: ctx.message.text,
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            phone: user.phone,
            role: user.role as 'guest' | 'admin',
          },
        });
        await ctx.reply(reply, { parse_mode: 'Markdown' });
      } catch (err) {
        console.error('[Telegram] Agent error:', err);
        await ctx.reply('Something went wrong. Please try again in a moment.');
      }
    });

    // Catch-all for unhandled updates
    this.bot.catch((err) => {
      console.error('[Telegram] Unhandled error:', err);
    });
  }

  private async getSession(telegramUserId: string) {
    const rows = await db
      .select()
      .from(telegramSessions)
      .where(eq(telegramSessions.telegramUserId, telegramUserId))
      .limit(1);
    return rows[0] ?? null;
  }
}
