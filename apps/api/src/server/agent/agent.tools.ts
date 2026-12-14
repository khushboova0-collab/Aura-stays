import type Anthropic from '@anthropic-ai/sdk';
import type { StaysService } from '../stays/stays.service.ts';
import type { BookingsService } from '../bookings/bookings.service.ts';
import type { AdminService } from '../admin/admin.service.ts';
import { db } from '../../db/index.ts';
import { agentAuditLog } from '../../db/schema.ts';

export type ToolName =
  | 'search_stays'
  | 'get_my_bookings'
  | 'cancel_booking'
  | 'get_all_bookings'
  | 'get_revenue_stats'
  | 'update_booking_status';

// ── Tool definitions (sent to Claude) ────────────────────────────────────────

export const USER_TOOLS: Anthropic.Tool[] = [
  {
    name: 'search_stays',
    description: 'Search available stays. Returns a list of stays with name, price, rating, and room options.',
    input_schema: {
      type: 'object',
      properties: {
        destination: { type: 'string', description: 'City or neighborhood, e.g. "Kyoto" or "Arashiyama"' },
        checkIn:  { type: 'string', description: 'Check-in date ISO format YYYY-MM-DD' },
        checkOut: { type: 'string', description: 'Check-out date ISO format YYYY-MM-DD' },
      },
      required: [],
    },
  },
  {
    name: 'get_my_bookings',
    description: 'Get all bookings for the authenticated user, most recent first.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'cancel_booking',
    description: 'Cancel a booking by its ID. Only works on the authenticated user\'s own bookings.',
    input_schema: {
      type: 'object',
      properties: {
        bookingId: { type: 'string', description: 'The numeric booking ID as a string' },
      },
      required: ['bookingId'],
    },
  },
];

export const ADMIN_TOOLS: Anthropic.Tool[] = [
  ...USER_TOOLS,
  {
    name: 'get_all_bookings',
    description: 'Admin only: Get all bookings across all users with guest details.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'get_revenue_stats',
    description: 'Admin only: Get revenue statistics — total revenue, booking counts by status, total nights booked, user counts.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'update_booking_status',
    description: 'Admin only: Update a booking status to Confirmed, Completed, or Cancelled.',
    input_schema: {
      type: 'object',
      properties: {
        bookingId: { type: 'string', description: 'The numeric booking ID' },
        status: { type: 'string', enum: ['Confirmed', 'Completed', 'Cancelled'] },
      },
      required: ['bookingId', 'status'],
    },
  },
];

// ── Tool executor ─────────────────────────────────────────────────────────────

interface ToolContext {
  userId: number;
  telegramUserId: string;
  role: 'guest' | 'admin';
  staysService: StaysService;
  bookingsService: BookingsService;
  adminService: AdminService;
  user: { id: number; email: string; name: string; phone?: string | null };
}

export async function executeTool(
  toolName: string,
  toolInput: Record<string, unknown>,
  ctx: ToolContext
): Promise<string> {
  // Audit every tool call
  const auditStart = Date.now();

  try {
    let result: unknown;

    switch (toolName as ToolName) {
      case 'search_stays': {
        const stays = await ctx.staysService.listAll();
        const filtered = stays.filter((s) => {
          if (toolInput.destination) {
            const dest = String(toolInput.destination).toLowerCase();
            return (
              s.name.toLowerCase().includes(dest) ||
              s.destination.toLowerCase().includes(dest) ||
              s.neighborhood.toLowerCase().includes(dest)
            );
          }
          return true;
        });
        result = filtered.slice(0, 5).map((s) => ({
          id: s.id,
          name: s.name,
          neighborhood: s.neighborhood,
          pricePerNight: s.pricePerNight,
          rating: s.rating,
          reviewCount: s.reviewCount,
          rooms: s.rooms.map((r) => ({ name: r.name, priceDelta: r.priceDelta })),
        }));
        break;
      }

      case 'get_my_bookings': {
        result = await ctx.bookingsService.listForUser(ctx.userId);
        break;
      }

      case 'cancel_booking': {
        if (ctx.role !== 'admin') {
          result = await ctx.bookingsService.cancelForUser(ctx.userId, String(toolInput.bookingId));
        } else {
          result = await ctx.adminService.updateBookingStatus(String(toolInput.bookingId), 'Cancelled');
        }
        break;
      }

      case 'get_all_bookings': {
        if (ctx.role !== 'admin') return JSON.stringify({ error: 'Admin access required.' });
        const overview = await ctx.adminService.getDashboardOverview();
        result = overview.bookings.slice(0, 20);
        break;
      }

      case 'get_revenue_stats': {
        if (ctx.role !== 'admin') return JSON.stringify({ error: 'Admin access required.' });
        const overview = await ctx.adminService.getDashboardOverview();
        result = overview.stats;
        break;
      }

      case 'update_booking_status': {
        if (ctx.role !== 'admin') return JSON.stringify({ error: 'Admin access required.' });
        result = await ctx.adminService.updateBookingStatus(
          String(toolInput.bookingId),
          String(toolInput.status)
        );
        break;
      }

      default:
        return JSON.stringify({ error: `Unknown tool: ${toolName}` });
    }

    const output = JSON.stringify(result);
    await logAudit(ctx.telegramUserId, ctx.userId, toolName, toolInput, { ok: true, ms: Date.now() - auditStart });
    return output;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    await logAudit(ctx.telegramUserId, ctx.userId, toolName, toolInput, { ok: false, error: msg });
    return JSON.stringify({ error: msg });
  }
}

async function logAudit(
  telegramUserId: string,
  userId: number,
  toolCalled: string,
  input: unknown,
  output: unknown
) {
  try {
    await db.insert(agentAuditLog).values({ telegramUserId, userId, toolCalled, input, output });
  } catch {
    // audit failure must never crash the agent
  }
}
