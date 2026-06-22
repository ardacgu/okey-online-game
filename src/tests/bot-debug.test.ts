import { describe, expect, it } from 'vitest';
import type { HandEvaluation } from '@/bots/evaluation';
import { createInitialGameState, discardTile } from '@/game-engine';
import {
  appendBotDebugLog,
  createBotDebugLogEntry,
  isLocalBotDebugEnabled,
  MAX_BOT_DEBUG_LOG_ENTRIES,
  type BotDebugLogEntry,
} from '@/lib/bot-debug';

function entry(index: number): BotDebugLogEntry {
  return {
    key: 'bot:' + index,
    playerId: 'bot',
    playerName: 'Bot',
    difficulty: 'hard',
    visibleDiscard: null,
    drawSource: 'drawPile',
    drawReason: 'test',
    improvementAfterDiscard: null,
    bestDiscardTileId: null,
    wouldDiscardTakenTile: null,
    discardedTileId: 'tile:' + index,
    declaresWin: false,
    winCheckPerformed: true,
  };
}

describe('local bot debug', () => {
  it('enables the overlay only for development with debugBots=1', () => {
    expect(isLocalBotDebugEnabled('1', 'development')).toBe(true);
    expect(isLocalBotDebugEnabled(undefined, 'development')).toBe(false);
    expect(isLocalBotDebugEnabled('0', 'development')).toBe(false);
    expect(isLocalBotDebugEnabled('1', 'production')).toBe(false);
    expect(isLocalBotDebugEnabled('1', 'test')).toBe(false);
  });

  it('keeps only the most recent twenty bot log entries without mutating the previous log', () => {
    const initial = [entry(0)];
    const log = Array.from({ length: MAX_BOT_DEBUG_LOG_ENTRIES + 5 }, (_, index) => entry(index + 1)).reduce(
      (entries, item) => appendBotDebugLog(entries, item),
      initial as readonly BotDebugLogEntry[],
    );

    expect(initial).toEqual([entry(0)]);
    expect(log).toHaveLength(MAX_BOT_DEBUG_LOG_ENTRIES);
    expect(log[0]?.key).toBe('bot:6');
    expect(log.at(-1)?.key).toBe('bot:25');
  });

  it('derives a debug entry without changing the source game state', () => {
    const initial = createInitialGameState({ random: () => 0.25 });
    const activePlayer = initial.players.find((player) => player.id === initial.activePlayerId);

    if (!activePlayer) {
      throw new Error('Missing active player.');
    }

    const botTurnState = discardTile(initial, activePlayer.id, activePlayer.hand[0].id);
    const before = JSON.stringify(botTurnState);
    const debugEntry = createBotDebugLogEntry(botTurnState, {
      playerId: botTurnState.activePlayerId,
      difficulty: 'medium',
      draw: {
        source: 'drawPile',
        reason: 'test',
        visibleTileId: activePlayer.hand[0].id,
        bestDiscardTileId: activePlayer.hand[0].id,
        takeDiscardOutcome: null,
      },
      discard: {
        tileId: activePlayer.hand[0].id,
        declaresWin: false,
        reason: 'test',
        candidates: [],
      },
      before: {} as HandEvaluation,
      afterDraw: null,
    });

    expect(JSON.stringify(botTurnState)).toBe(before);
    expect(debugEntry.playerId).toBe(botTurnState.activePlayerId);
    expect(debugEntry.discardedTileId).toBe(activePlayer.hand[0].id);
  });
});
