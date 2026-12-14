import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { agentConversations } from '../../db/schema.ts';

export type MessageRole = 'user' | 'assistant';

export interface ConversationMessage {
  role: MessageRole;
  content: string;
}

const MAX_MESSAGES = 20; // keep last 20 turns to stay within context limits

export async function loadHistory(telegramUserId: string): Promise<ConversationMessage[]> {
  const rows = await db
    .select()
    .from(agentConversations)
    .where(eq(agentConversations.telegramUserId, telegramUserId))
    .limit(1);
  return (rows[0]?.messages as ConversationMessage[]) ?? [];
}

export async function saveHistory(
  telegramUserId: string,
  messages: ConversationMessage[]
): Promise<void> {
  const trimmed = messages.slice(-MAX_MESSAGES);
  await db
    .insert(agentConversations)
    .values({ telegramUserId, messages: trimmed })
    .onConflictDoUpdate({
      target: agentConversations.telegramUserId,
      set: { messages: trimmed, updatedAt: new Date() },
    });
}

export async function clearHistory(telegramUserId: string): Promise<void> {
  await db
    .delete(agentConversations)
    .where(eq(agentConversations.telegramUserId, telegramUserId));
}
