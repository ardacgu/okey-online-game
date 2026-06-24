import type { BotDifficulty } from '@/types/game';

export const BOT_THINKING_MS: Readonly<Record<BotDifficulty, number>> = {
  easy: 3500,
  medium: 5500,
  hard: 7500,
};

export function getBotThinkingDelay(difficulty: BotDifficulty): number {
  return BOT_THINKING_MS[difficulty];
}
