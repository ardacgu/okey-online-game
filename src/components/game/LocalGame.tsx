'use client';

import { useEffect, useMemo, useReducer } from 'react';
import { executeDevelopmentTurn } from '@/bots/development-turn';
import { executeBotTurn, type BotTurnDecision } from '@/bots/strategy';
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
import type { BotDifficulty, GameState, IndicatorTile, Player, Tile, TileColor, TileNumber } from '@/types/game';
import { createRackLayout, getRackTiles, type RackLayout } from '@/lib/rack-layout';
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
  rackLayout: RackLayout;
  message: string | null;
  botDecision: BotTurnDecision | null;
  nextBotDifficulty: BotDifficulty;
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
  | { type: 'setRackLayout'; layout: RackLayout }
  | { type: 'setBotDifficulty'; difficulty: BotDifficulty }
  | { type: 'botTurn' }
  | { type: 'loadStandardWinHand' }
  | { type: 'loadSevenPairsHand' }
  | { type: 'closeWinDialog' }
  | { type: 'developmentTurn' };

export function LocalGame() {
  const [localState, dispatch] = useReducer(localGameReducer, undefined, createLocalGameState);
  const humanPlayer = localState.game.players.find((player) => !player.isBot) ?? localState.game.players[0];
  const activePlayer = localState.game.players.find((player) => player.id === localState.game.activePlayerId);
  const sortedHumanTiles = useMemo(() => getRackTiles(createRackLayout(humanPlayer.hand, localState.rackLayout), humanPlayer.hand).flat(), [
    humanPlayer.hand,
    localState.rackLayout,
  ]);
  const previousPlayerId = getPreviousPlayerId(localState.game.players, localState.game.activePlayerId);
  const isHumanTurn = localState.game.activePlayerId === humanPlayer.id;
  const canDraw = isHumanTurn && localState.game.phase === 'waitingForDraw';
  const canTakeDiscard = canDraw && (localState.game.discardPiles[previousPlayerId] ?? []).length > 0;
  const canDiscard = isHumanTurn && localState.game.phase === 'waitingForDiscard' && Boolean(localState.selectedTileId);
  const actionHint = getActionHint(localState.game, Boolean(activePlayer?.isBot), humanPlayer.id);

  useEffect(() => {
    if (!activePlayer?.isBot || localState.game.status === 'finished') {
      return;
    }

    const timeoutId = window.setTimeout(() => dispatch({ type: 'botTurn' }), 650);

    return () => window.clearTimeout(timeoutId);
  }, [activePlayer?.id, activePlayer?.isBot, localState.game.revision, localState.game.status]);

  return (
    <div className="mx-auto grid w-full min-w-0 max-w-7xl gap-4 px-3 py-4 sm:px-5 lg:py-6">
      <div className="grid gap-3 xl:grid-cols-[1fr_auto] xl:items-start">
        <GameStatus state={localState.game} actionHint={actionHint} />
        <DifficultySelector
          value={localState.nextBotDifficulty}
          onChange={(difficulty) => dispatch({ type: 'setBotDifficulty', difficulty })}
        />
      </div>
      <GameTable
        state={localState.game}
        humanPlayer={humanPlayer}
        sortedHumanTiles={sortedHumanTiles}
        selectedTileId={localState.selectedTileId}
        canDraw={canDraw}
        canTakeDiscard={canTakeDiscard}
        canDiscard={canDiscard}
        previousPlayerId={previousPlayerId}
        onDraw={() => dispatch({ type: 'drawTile' })}
        onTakeDiscard={() => dispatch({ type: 'takeDiscard' })}
        onDiscardSelected={() => dispatch({ type: 'discardSelected' })}
        onDeclareWin={() => dispatch({ type: 'declareWin' })}
        humanRack={
          <TileRack
            tiles={sortedHumanTiles}
            selectedTileId={localState.selectedTileId}
            disabled={localState.game.activePlayerId !== humanPlayer.id || localState.game.phase !== 'waitingForDiscard'}
            layout={localState.rackLayout}
            onSelect={(tileId) => dispatch({ type: 'selectTile', tileId })}
            onLayoutChange={(layout) => dispatch({ type: 'setRackLayout', layout })}
          />
        }
      />
      <div className="grid gap-3">
        <GameControls
          phase={localState.game.phase}
          isHumanTurn={isHumanTurn}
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
        <BotAnalysis decision={localState.botDecision} activePlayerName={activePlayer?.isBot ? activePlayer.name : null} />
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
        return createLocalGameState(Math.floor(Math.random() * 1_000_000_000), state.nextBotDifficulty);
      case 'loadStandardWinHand':
        return createLocalGameStateWithHand(createStandardWinTestHand(), state.nextBotDifficulty);
      case 'loadSevenPairsHand':
        return createLocalGameStateWithHand(createSevenPairsTestHand(), state.nextBotDifficulty);
      case 'selectTile':
        return {
          ...state,
          selectedTileId: state.selectedTileId === action.tileId ? null : action.tileId,
          message: null,
        };
      case 'drawTile':
        return {
          ...state,
          ...withGame(state, drawTileFromPile(state.game, state.game.activePlayerId)),
          selectedTileId: null,
          message: null,
        };
      case 'takeDiscard':
        return {
          ...state,
          ...withGame(state, takePreviousDiscard(state.game, state.game.activePlayerId)),
          selectedTileId: null,
          message: null,
        };
      case 'discardSelected':
        if (!state.selectedTileId) {
          return { ...state, message: 'Bitte wähle zuerst einen Stein aus.' };
        }

        return {
          ...state,
          ...withGame(state, discardTile(state.game, state.game.activePlayerId, state.selectedTileId)),
          selectedTileId: null,
          message: null,
        };
      case 'declareWin':
        if (!state.selectedTileId) {
          return { ...state, message: 'Bitte wähle zuerst einen Stein aus.' };
        }

        return {
          ...state,
          ...withGame(state, discardTileAndDeclareWin(state.game, state.game.activePlayerId, state.selectedTileId)),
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
        return { ...state, sortMode: 'color', rackLayout: createRackLayout(sortTilesForDisplay(getHumanPlayer(state.game).hand, 'color')), message: null };
      case 'sortByNumber':
        return { ...state, sortMode: 'number', rackLayout: createRackLayout(sortTilesForDisplay(getHumanPlayer(state.game).hand, 'number')), message: null };
      case 'setRackLayout':
        return { ...state, sortMode: 'dealt', rackLayout: action.layout, message: null };
      case 'setBotDifficulty':
        return { ...state, nextBotDifficulty: action.difficulty };
      case 'botTurn': {
        const result = executeBotTurn(state.game, state.game.activePlayerId);

        return {
          ...state,
          ...withGame(state, result.state),
          botDecision: result.decision,
          selectedTileId: null,
          showWinDialog: Boolean(result.state.result) || state.showWinDialog,
          message: null,
        };
      }
      case 'developmentTurn':
        return {
          ...state,
          ...withGame(state, executeDevelopmentTurn(state.game)),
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

function createLocalGameState(seed = 20260617, difficulty: BotDifficulty = 'medium'): LocalGameState {
  const game = createInitialGameState({ players: createPlayers(difficulty), random: createSeededRandom(seed) });
  const human = getHumanPlayer(game);

  return {
    game,
    selectedTileId: null,
    sortMode: 'dealt',
    rackLayout: createRackLayout(human.hand),
    message: null,
    botDecision: null,
    nextBotDifficulty: difficulty,
    showWinDialog: false,
  };
}

function createLocalGameStateWithHand(hand: readonly Tile[], difficulty: BotDifficulty = 'medium'): LocalGameState {
  const game = createInitialGameState({ players: createPlayers(difficulty), random: createSeededRandom(20260617) });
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
    rackLayout: createRackLayout(hand),
    message: 'Kontrollierte Testhand geladen. Wähle den letzten Stein und melde den Gewinn.',
    botDecision: null,
    nextBotDifficulty: difficulty,
    showWinDialog: false,
  };
}

function createPlayers(difficulty: BotDifficulty): readonly Player[] {
  return [
    { id: 'human', name: 'Du', seatIndex: 0, playerType: 'human', isBot: false, hand: [] },
    { id: 'opponent-left', name: 'Mira', seatIndex: 1, playerType: 'bot', isBot: true, botDifficulty: difficulty, hand: [] },
    { id: 'opponent-top', name: 'Emir', seatIndex: 2, playerType: 'bot', isBot: true, botDifficulty: difficulty, hand: [] },
    { id: 'opponent-right', name: 'Leyla', seatIndex: 3, playerType: 'bot', isBot: true, botDifficulty: difficulty, hand: [] },
  ];
}

function withGame(state: LocalGameState, game: GameState): Pick<LocalGameState, 'game' | 'rackLayout'> {
  const human = getHumanPlayer(game);

  return {
    game,
    rackLayout: createRackLayout(sortTilesForDisplay(human.hand, state.sortMode), state.rackLayout),
  };
}

function getHumanPlayer(game: GameState): Player {
  return game.players.find((player) => !player.isBot) ?? game.players[0];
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

function DifficultySelector({
  value,
  onChange,
}: Readonly<{
  value: BotDifficulty;
  onChange: (difficulty: BotDifficulty) => void;
}>) {
  const options: readonly BotDifficulty[] = ['easy', 'medium', 'hard'];

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-3 text-slate-950 shadow-sm" aria-label={de.game.botDifficulty}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{de.game.botDifficulty}</div>
          <div className="text-xs text-slate-500">{de.game.nextGameDifficulty}</div>
        </div>
        <div className="inline-grid grid-cols-3 rounded-md border border-slate-200 bg-slate-50 p-1">
          {options.map((difficulty) => (
            <button
              key={difficulty}
              type="button"
              className={[
                'rounded px-3 py-2 text-xs font-bold outline-none transition focus-visible:ring-4 focus-visible:ring-cyan-300',
                value === difficulty ? 'bg-slate-950 text-white' : 'text-slate-700 hover:bg-white',
              ].join(' ')}
              onClick={() => onChange(difficulty)}
            >
              {difficulty}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function BotAnalysis({
  decision,
  activePlayerName,
}: Readonly<{
  decision: BotTurnDecision | null;
  activePlayerName: string | null;
}>) {
  return (
    <details className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-950 shadow-sm">
      <summary className="cursor-pointer font-bold">{de.game.botAnalysis}</summary>
      <div className="mt-3 grid gap-2 text-slate-700">
        {activePlayerName ? <p>{activePlayerName}: {de.game.botThinking}</p> : null}
        {decision ? (
          <>
            <p>
              {decision.playerId} ({decision.difficulty}) · Score {Math.round(decision.before.score)}
              {decision.afterDraw ? ' -> ' + Math.round(decision.afterDraw.score) : ''}
            </p>
            <p>Ziehen: {decision.draw?.source ?? 'nicht nötig'} · {decision.draw?.reason ?? '-'}</p>
            <p>Ablegen: {decision.discard?.tileId ?? '-'} · {decision.discard?.reason ?? '-'}</p>
          </>
        ) : (
          <p>{de.game.noBotDecision}</p>
        )}
      </div>
    </details>
  );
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
