import { Injectable, Inject } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { StaysService } from '../stays/stays.service.ts';
import { BookingsService } from '../bookings/bookings.service.ts';
import { AdminService } from '../admin/admin.service.ts';
import { USER_TOOLS, ADMIN_TOOLS, executeTool } from './agent.tools.ts';
import { USER_SYSTEM_PROMPT, ADMIN_SYSTEM_PROMPT } from './agent.prompts.ts';
import { loadHistory, saveHistory, type ConversationMessage } from './agent.memory.ts';

const MAX_TOOL_ROUNDS = 6; // prevent infinite loops

@Injectable()
export class AgentService {
  private readonly anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
  });

  constructor(
    @Inject(StaysService) private readonly staysService: StaysService,
    @Inject(BookingsService) private readonly bookingsService: BookingsService,
    @Inject(AdminService) private readonly adminService: AdminService,
  ) {}

  async run(opts: {
    telegramUserId: string;
    userMessage: string;
    user: { id: number; email: string; name: string; phone?: string | null; role: 'guest' | 'admin' };
  }): Promise<string> {
    const { telegramUserId, userMessage, user } = opts;
    const isAdmin = user.role === 'admin';

    const history = await loadHistory(telegramUserId);
    history.push({ role: 'user', content: userMessage });

    const tools = isAdmin ? ADMIN_TOOLS : USER_TOOLS;
    const systemPrompt = isAdmin ? ADMIN_SYSTEM_PROMPT : USER_SYSTEM_PROMPT;

    // Build Anthropic messages array (tool_result blocks need prior assistant turns)
    const anthropicMessages: Anthropic.MessageParam[] = history.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    let round = 0;
    let finalText = '';

    // ReAct loop — reason → act → observe → repeat until text response
    while (round < MAX_TOOL_ROUNDS) {
      round++;

      const response = await this.anthropic.messages.create({
        model: 'claude-opus-4-5',
        max_tokens: 1024,
        system: systemPrompt,
        tools,
        messages: anthropicMessages,
      });

      if (response.stop_reason === 'end_turn') {
        // Extract plain text from content blocks
        finalText = response.content
          .filter((b): b is Anthropic.TextBlock => b.type === 'text')
          .map((b) => b.text)
          .join('\n')
          .trim();
        break;
      }

      if (response.stop_reason === 'tool_use') {
        // Add assistant message with tool_use blocks
        anthropicMessages.push({ role: 'assistant', content: response.content });

        // Execute all tool calls in this round (Claude may call multiple)
        const toolResults: Anthropic.ToolResultBlockParam[] = [];
        for (const block of response.content) {
          if (block.type !== 'tool_use') continue;
          const result = await executeTool(
            block.name,
            block.input as Record<string, unknown>,
            {
              userId: user.id,
              telegramUserId,
              role: user.role,
              staysService: this.staysService,
              bookingsService: this.bookingsService,
              adminService: this.adminService,
              user,
            }
          );
          toolResults.push({ type: 'tool_result', tool_use_id: block.id, content: result });
        }

        // Add tool results for next round
        anthropicMessages.push({ role: 'user', content: toolResults });
        continue;
      }

      // Unexpected stop reason — treat as max_tokens or similar
      finalText = 'Sorry, I ran into a problem processing your request. Please try again.';
      break;
    }

    if (!finalText) {
      finalText = 'Sorry, I could not complete that request. Please try again.';
    }

    // Persist only the user/assistant text turns (not tool internals)
    history.push({ role: 'assistant', content: finalText });
    await saveHistory(telegramUserId, history);

    return finalText;
  }
}
