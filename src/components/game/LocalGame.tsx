'use client';

import { useMemo, useReducer } from 'react';
import { executeDevelopmentTurn } from '@/bots/development-turn';
import { de } from '@/i18n/de';
import {
  createInitialGameState,
  discardTile,
  drawTileFromPile,
  getPreviousPlayerId,
  sortTilesByColorThenNumber,
  sortTilesByNumberThenColor,
  takePreviousDiscard,
} from '@/game-engine';
import type { GameState, Tile } from '@/types/game';
import { GameControls } from './GameControls';
import { GameMessage } from './GameMessage';
import { GameStatus } from './GameStatus';
import { GameTable } from './GameTable';
import { TileRack } from './TileRack';

type SortMode = 'dealt' | 'color' | 'number';

type LocalGameState = Readonly<{
  game: GameState;
  selectedTileId: string | null;
  sortMode: SortMode;
  message: string | null;
}>;

type LocalGameAction =
  | { type: 'newGame' }
  | { type: 'selectTile'; tileId: string }
  | { type: 'drawTile' }
  | { type: 'takeDiscard' }
  | { type: 'discardSelected' }
  | { type: 'sortByColor' }
  | { type: 'sortByNumber' }
  | { type: 'developmentTurn' };

export function LocalGame() {
  const [localState, dispatch] = useReducer(localGameReducer, undefined, createLocalGameState);
  const humanPlayer = localState.game.players.find((player) => !player.isBot) ?? localState.game.players[0];
  const activePlayer = localState.game.players.find((player) => player.id === localState.game.activePlayerId);
  const sortedHumanTiles = useMemo(
    () => sortTilesForDisplay(humanPlayer.hand, localState.sortMode),
    [humanPlayer.hand, localState.sortMode],
  );
  const previousPlayerId = getPreviousPlayerId(localState.game.players, localState.game.activePlayerId);
  const canTakeDiscard = (localState.game.discardPiles[previousPlayerId] ?? []).length > 0;
  const actionHint = getActionHint(localState.game, Boolean(activePlayer?.isBot), humanPlayer.id);

  return (
    <div className="mx-auto grid w-full min-w-0 max-w-7xl gap-4 px-3 py-4 sm:px-5 lg:grid-cols-[1fr_340px] lg:py-6">
      <GameTable
        state={localState.game}
        humanPlayer={humanPlayer}
        sortedHumanTiles={sortedHumanTiles}
        selectedTileId={localState.selectedTileId}
        humanRack={
          <TileRack
            tiles={sortedHumanTiles}
            selectedTileId={localState.selectedTileId}
            disabled={localState.game.activePlayerId !== humanPlayer.id || localState.game.phase !== 'waitingForDiscard'}
            onSelect={(tileId) => dispatch({ type: 'selectTile', tileId })}
          />
        }
      />
      <div className="grid content-start gap-3">
        <GameStatus state={localState.game} actionHint={actionHint} />
        <GameControls
          phase={localState.game.phase}
          isHumanTurn={localState.game.activePlayerId === humanPlayer.id}
          isOpponentTurn={Boolean(activePlayer?.isBot)}
          hasSelectedTile={Boolean(localState.selectedTileId)}
          canTakeDiscard={canTakeDiscard}
          onDraw={() => dispatch({ type: 'drawTile' })}
          onTakeDiscard={() => dispatch({ type: 'takeDiscard' })}
          onDiscard={() => dispatch({ type: 'discardSelected' })}
          onSortByColor={() => dispatch({ type: 'sortByColor' })}
          onSortByNumber={() => dispatch({ type: 'sortByNumber' })}
          onDevelopmentTurn={() => dispatch({ type: 'developmentTurn' })}
          onNewGame={() => dispatch({ type: 'newGame' })}
        />
        <GameMessage message={localState.message} />
      </div>
    </div>
  );
}

function localGameReducer(state: LocalGameState, action: LocalGameAction): LocalGameState {
  try {
    switch (action.type) {
      case 'newGame':
        return createLocalGameState(Math.floor(Math.random() * 1_000_000_000));
      case 'selectTile':
        return {
          ...state,
          selectedTileId: state.selectedTileId === action.tileId ? null : action.tileId,
          message: null,
        };
      case 'drawTile':
        return {
          ...state,
          game: drawTileFromPile(state.game, state.game.activePlayerId),
          selectedTileId: null,
          message: null,
        };
      case 'takeDiscard':
        return {
          ...state,
          game: takePreviousDiscard(state.game, state.game.activePlayerId),
          selectedTileId: null,
          message: null,
        };
      case 'discardSelected':
        if (!state.selectedTileId) {
          return { ...state, message: 'Bitte wähle zuerst einen Stein aus.' };
        }

        return {
          ...state,
          game: discardTile(state.game, state.game.activePlayerId, state.selectedTileId),
          selectedTileId: null,
          message: null,
        };
      case 'sortByColor':
        return { ...state, sortMode: 'color', message: null };
      case 'sortByNumber':
        return { ...state, sortMode: 'number', message: null };
      case 'developmentTurn':
        return {
          ...state,
          game: executeDevelopmentTurn(state.game),
          selectedTileId: null,
          message: null,
        };
    }
  } catch (error) {
    return {
      ...state,
      message: error instanceof Error ? error.message : 'Die Aktion konnte nicht ausgeführt werden.',
    };
  }
}

function createLocalGameState(seed = 20260617): LocalGameState {
  return {
    game: createInitialGameState({ random: createSeededRandom(seed) }),
    selectedTileId: null,
    sortMode: 'dealt',
    message: null,
  };
}

function createSeededRandom(seed: number) {
  let state = seed;

  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function sortTilesForDisplay(tiles: readonly Tile[], sortMode: SortMode): readonly Tile[] {
  if (sortMode === 'color') {
    return sortTilesByColorThenNumber(tiles);
  }

  if (sortMode === 'number') {
    return sortTilesByNumberThenColor(tiles);
  }

  return tiles;
}

function getActionHint(game: GameState, isOpponentTurn: boolean, humanPlayerId: string): string {
  if (game.phase === 'finished') {
    return de.game.hints.finished;
  }

  if (isOpponentTurn) {
    return de.game.hints.opponent;
  }

  if (game.activePlayerId !== humanPlayerId) {
    return de.game.hints.opponent;
  }

  return game.phase === 'waitingForDraw' ? de.game.hints.humanDraw : de.game.hints.humanDiscard;
}
