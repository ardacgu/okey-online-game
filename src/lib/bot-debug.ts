import type { BotTurnDecision } from '@/bots/strategy';
import type { GameState, Tile } from '@/types/game';

export const MAX_BOT_DEBUG_LOG_ENTRIES = 20;

export type BotDebugLogEntry = Readonly<{
  key: string;
  playerId: string;
  playerName: string;
  difficulty: string;
  visibleDiscard: Tile | null;
  drawSource: 'drawPile' | 'previousDiscard' | null;
  drawReason: string | null;
  improvementAfterDiscard: number | null;
  bestDiscardTileId: string | null;
  wouldDiscardTakenTile: boolean | null;
  discardedTileId: string | null;
  declaresWin: boolean;
  winCheckPerformed: boolean;
}>;

export function isLocalBotDebugEnabled(debugBots: string | undefined, nodeEnvironment: string | undefined): boolean {
  return nodeEnvironment === 'development' && debugBots === '1';
}

export function createBotDebugLogEntry(state: GameState, decision: BotTurnDecision): BotDebugLogEntry {
  const player = state.players.find((candidate) => candidate.id === decision.playerId);
  const visibleDiscard = findTileById(state, decision.draw?.visibleTileId ?? null);
  const takeOutcome = decision.draw?.takeDiscardOutcome ?? null;

  return {
    key: decision.playerId + ':' + state.revision,
    playerId: decision.playerId,
    playerName: player?.name ?? decision.playerId,
    difficulty: decision.difficulty,
    visibleDiscard,
    drawSource: decision.draw?.source ?? null,
    drawReason: decision.draw?.reason ?? null,
    improvementAfterDiscard: takeOutcome?.improvementAfterDiscard ?? null,
    bestDiscardTileId: takeOutcome?.bestDiscardTileId ?? null,
    wouldDiscardTakenTile: takeOutcome?.wouldDiscardTakenTile ?? null,
    discardedTileId: decision.discard?.tileId ?? null,
    declaresWin: decision.discard?.declaresWin ?? false,
    winCheckPerformed: decision.discard !== null,
  };
}

export function appendBotDebugLog(
  entries: readonly BotDebugLogEntry[],
  entry: BotDebugLogEntry,
): readonly BotDebugLogEntry[] {
  return [...entries, entry].slice(-MAX_BOT_DEBUG_LOG_ENTRIES);
}

export function formatBotDebugTile(tile: Tile | null): string {
  if (!tile) {
    return '—';
  }

  if (tile.kind === 'false-joker') {
    return 'FJ';
  }

  return tile.color.charAt(0).toUpperCase() + tile.number;
}

function findTileById(state: GameState, tileId: string | null): Tile | null {
  if (!tileId) {
    return null;
  }

  for (const pile of Object.values(state.discardPiles)) {
    const tile = pile.find((candidate) => candidate.id === tileId);

    if (tile) {
      return tile;
    }
  }

  return null;
}
