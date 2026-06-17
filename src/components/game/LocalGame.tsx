'use client';

import { useMemo, useReducer } from 'react';
import { executeDevelopmentTurn } from '@/bots/development-turn';
import { de } from '@/i18n/de';
import {
  createInitialGameState,
  discardTile,
  discardTileAndDeclareWin,
  drawTileFromPile,
  findWinningArrangement,
  getPreviousPlayerId,
  sortTilesByColorThenNumber,
  sortTilesByNumberThenColor,
  takePreviousDiscard,
} from '@/game-engine';
import type { GameState, IndicatorTile, Tile, TileColor, TileNumber } from '@/types/game';
import { GameControls } from './GameControls';
import { GameMessage } from './GameMessage';
import { GameStatus } from './GameStatus';
import { GameTable } from './GameTable';
import { TileRack } from './TileRack';
import { WinDialog } from './WinDialog';

type SortMode = 'dealt' | 'color' | 'number';

type LocalGameState = Readonly<{
  game: GameState;
  selectedTileId: string | null;
  sortMode: SortMode;
  message: string | null;
  showWinDialog: boolean;
}>;

type LocalGameAction =
  | { type: 'newGame' }
  | { type: 'selectTile'; tileId: string }
  | { type: 'drawTile' }
  | { type: 'takeDiscard' }
  | { type: 'discardSelected' }
  | { type: 'declareWin' }
  | { type: 'checkHand' }
  | { type: 'sortByColor' }
  | { type: 'sortByNumber' }
  | { type: 'loadStandardWinHand' }
  | { type: 'loadSevenPairsHand' }
  | { type: 'closeWinDialog' }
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
          onDeclareWin={() => dispatch({ type: 'declareWin' })}
          onCheckHand={() => dispatch({ type: 'checkHand' })}
          onSortByColor={() => dispatch({ type: 'sortByColor' })}
          onSortByNumber={() => dispatch({ type: 'sortByNumber' })}
          onLoadStandardWinHand={() => dispatch({ type: 'loadStandardWinHand' })}
          onLoadSevenPairsHand={() => dispatch({ type: 'loadSevenPairsHand' })}
          onDevelopmentTurn={() => dispatch({ type: 'developmentTurn' })}
          onNewGame={() => dispatch({ type: 'newGame' })}
        />
        <GameMessage message={localState.message} />
      </div>
      {localState.game.result && localState.showWinDialog ? (
        <WinDialog
          result={localState.game.result}
          players={localState.game.players}
          onClose={() => dispatch({ type: 'closeWinDialog' })}
          onNewGame={() => dispatch({ type: 'newGame' })}
        />
      ) : null}
    </div>
  );
}

function localGameReducer(state: LocalGameState, action: LocalGameAction): LocalGameState {
  try {
    switch (action.type) {
      case 'newGame':
        return createLocalGameState(Math.floor(Math.random() * 1_000_000_000));
      case 'loadStandardWinHand':
        return createLocalGameStateWithHand(createStandardWinTestHand());
      case 'loadSevenPairsHand':
        return createLocalGameStateWithHand(createSevenPairsTestHand());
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
      case 'declareWin':
        if (!state.selectedTileId) {
          return { ...state, message: 'Bitte wähle zuerst einen Stein aus.' };
        }

        return {
          ...state,
          game: discardTileAndDeclareWin(state.game, state.game.activePlayerId, state.selectedTileId),
          selectedTileId: null,
          showWinDialog: true,
          message: null,
        };
      case 'checkHand':
        return {
          ...state,
          message: getHandCheckMessage(state),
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
      case 'closeWinDialog':
        return {
          ...state,
          showWinDialog: false,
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
    showWinDialog: false,
  };
}

function createLocalGameStateWithHand(hand: readonly Tile[]): LocalGameState {
  const game = createInitialGameState({ random: createSeededRandom(20260617) });
  const playerIds = game.players.map((player) => player.id);
  const indicatorTile: IndicatorTile = {
    id: 'test-indicator-red-5',
    kind: 'number',
    color: 'red',
    number: 5,
    copy: 1,
  };

  return {
    game: {
      ...game,
      phase: 'waitingForDiscard',
      status: 'active',
      activePlayerId: 'human',
      indicatorTile,
      okeyTile: { color: 'red', number: 6 },
      drawPile: [],
      players: game.players.map((player) => (player.id === 'human' ? { ...player, hand } : { ...player, hand: [] })),
      discardPiles: Object.fromEntries(playerIds.map((playerId) => [playerId, []])),
      finishReason: null,
      result: null,
      lastAction: {
        type: 'initialDeal',
        playerId: 'human',
        tileId: null,
        turnNumber: game.turnNumber,
        message: 'Eine kontrollierte Testhand wurde geladen.',
      },
    },
    selectedTileId: null,
    sortMode: 'dealt',
    message: 'Kontrollierte Testhand geladen. Wähle den letzten Stein und melde den Gewinn.',
    showWinDialog: false,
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

function getHandCheckMessage(state: LocalGameState): string {
  const humanPlayer = state.game.players.find((player) => !player.isBot) ?? state.game.players[0];
  const handToCheck =
    state.selectedTileId && humanPlayer.hand.length === 15
      ? humanPlayer.hand.filter((tile) => tile.id !== state.selectedTileId)
      : humanPlayer.hand;

  try {
    const arrangement = findWinningArrangement(handToCheck, state.game.okeyTile);

    if (!arrangement) {
      return de.game.handCheckNoWin;
    }

    return arrangement.type === 'sevenPairs' ? de.game.handCheckSevenPairs : de.game.handCheckStandard;
  } catch (error) {
    return error instanceof Error ? error.message : de.game.handCheckNoWin;
  }
}

function createStandardWinTestHand(): readonly Tile[] {
  return [
    t('red', 1),
    t('blue', 1),
    t('black', 1),
    t('red', 2),
    t('red', 3),
    t('red', 4),
    t('blue', 5),
    t('blue', 6),
    t('blue', 7),
    t('blue', 8),
    t('red', 9),
    t('blue', 9, 2),
    t('black', 9),
    t('yellow', 9),
    t('yellow', 13, 1, 'test-discard-standard'),
  ];
}

function createSevenPairsTestHand(): readonly Tile[] {
  return [
    t('red', 1, 1),
    t('red', 1, 2),
    t('blue', 2, 1),
    t('blue', 2, 2),
    t('black', 3, 1),
    t('black', 3, 2),
    t('yellow', 4, 1),
    t('yellow', 4, 2),
    t('red', 5, 1),
    t('red', 5, 2),
    t('blue', 8, 1),
    t('blue', 8, 2),
    t('black', 9, 1),
    t('black', 9, 2),
    t('yellow', 13, 1, 'test-discard-seven-pairs'),
  ];
}

function t(color: TileColor, number: TileNumber, copy = 1, id = 'test-' + color + '-' + number + '-' + copy): Tile {
  return {
    id,
    kind: 'number',
    color,
    number,
    copy: copy as 1 | 2,
  };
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
