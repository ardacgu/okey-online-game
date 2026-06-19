'use client';

import Link from 'next/link';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { executeDevelopmentTurn } from '@/bots/development-turn';
import { executeBotTurn, type BotTurnDecision } from '@/bots/strategy';
import { de } from '@/i18n/de';
import {
  createInitialGameState,
  discardTile,
  discardTileAndDeclareVisibleWin,
  drawTileFromPile,
  findWinningArrangement,
  getTakeablePreviousDiscard,
  sortTilesByColorThenNumber,
  sortTilesByNumberThenColor,
  takePreviousDiscard,
  InvalidVisibleWinningArrangementError,
  validateVisibleWinningArrangement,
} from '@/game-engine';
import type { BotDifficulty, GameState, IndicatorTile, Player, Tile, TileColor, TileNumber } from '@/types/game';
import { createRackLayout, getRackTiles, removeTileFromRack, type RackLayout, type RackPosition } from '@/lib/rack-layout';
import { getOkeyLabel } from '@/lib/tile-format';
import {
  createBotMovementSequence,
  hasPassedDragThreshold,
  resolveTableDrop,
  type DraggedTile,
  type PointerPosition,
  type TableDropTarget,
  type TileMovement,
} from '@/lib/table-interaction';
import { GameControls } from './GameControls';
import { GameMessage } from './GameMessage';
import { GameTable } from './GameTable';
import { TileBack } from './TileBack';
import { TileRack } from './TileRack';
import { TileView } from './TileView';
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
  invalidMeldTileIds: readonly string[];
}>;

type LocalGameAction =
  | { type: 'newGame' }
  | { type: 'applyGame'; game: GameState; rackLayout: RackLayout; botDecision?: BotTurnDecision | null; showWinDialog?: boolean; message?: string | null }
  | { type: 'setMessage'; message: string | null }
  | { type: 'setInvalidMelds'; tileIds: readonly string[]; message: string | null }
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
  | { type: 'closeWinDialog' }
  | { type: 'developmentTurn' };

type DragSession = Readonly<{
  pointerId: number;
  source: DraggedTile;
  start: PointerPosition;
  originRect: DOMRect;
  isActive: boolean;
}>;

type PlainRect = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;

type VisualMovement = Readonly<{
  movement: TileMovement;
  from: PlainRect;
  to: PlainRect;
  phase: 'start' | 'moving';
}>;

export function LocalGame() {
  const [localState, dispatch] = useReducer(localGameReducer, undefined, createLocalGameState);
  const [dragTarget, setDragTarget] = useState<TableDropTarget>({ type: 'none' });
  const [dragPreview, setDragPreview] = useState<DraggedTile | null>(null);
  const [visualMovement, setVisualMovement] = useState<VisualMovement | null>(null);
  const dragSession = useRef<DragSession | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const animationLockedRef = useRef(false);
  const reducedMotion = usePrefersReducedMotion();
  const humanPlayer = localState.game.players.find((player) => !player.isBot) ?? localState.game.players[0];
  const activePlayer = localState.game.players.find((player) => player.id === localState.game.activePlayerId);
  const sortedHumanTiles = useMemo(() => getRackTiles(createRackLayout(humanPlayer.hand, localState.rackLayout), humanPlayer.hand).flat().filter(isTile), [
    humanPlayer.hand,
    localState.rackLayout,
  ]);
  const humanPreviousDiscard = getTakeablePreviousDiscard(localState.game, humanPlayer.id);
  const previousPlayerId = humanPreviousDiscard.previousPlayerId;
  const isHumanTurn = localState.game.activePlayerId === humanPlayer.id;
  const canDraw = isHumanTurn && localState.game.phase === 'waitingForDraw';
  const canTakeDiscard = canDraw && humanPreviousDiscard.canTake;
  const canDropRackTile = isHumanTurn && localState.game.phase === 'waitingForDiscard';
  const actionHint = getActionHint(localState.game, Boolean(activePlayer?.isBot), humanPlayer.id);

  useEffect(() => {
    if (!activePlayer?.isBot || localState.game.status === 'finished' || animationLockedRef.current) {
      return;
    }

    const timeoutId = window.setTimeout(() => runBotTurn(activePlayer.id), reducedMotion ? 120 : 650);
    timerRef.current = timeoutId;

    return () => window.clearTimeout(timeoutId);
  // The bot timer intentionally captures the current rendered game state.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePlayer?.id, activePlayer?.isBot, localState.game.revision, localState.game.status, reducedMotion]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        cancelDrag();
      }
    };

    window.addEventListener('keydown', handleEscape);

    return () => {
      window.removeEventListener('keydown', handleEscape);
      cancelDrag();
      clearRuntimeEffects();
    };
  // Escape/unmount cleanup must be registered once for the active component lifetime.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function dispatchSafely(action: LocalGameAction) {
    if (action.type === 'newGame') {
      cancelDrag();
      clearRuntimeEffects();
    }

    dispatch(action);
  }

  function dispatchClickAlternative(action: Extract<LocalGameAction, { type: 'drawTile' | 'takeDiscard' | 'discardSelected' | 'declareWin' }>) {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }

    dispatchSafely(action);
  }

  function startDrawPileDrag(event: React.PointerEvent<HTMLButtonElement>) {
    if (!canDraw || animationLockedRef.current) {
      return;
    }

    startTableDrag(event, {
      sourceType: 'drawPile',
      tileId: null,
      tile: null,
      originRackPosition: null,
      isFaceDown: true,
    });
  }

  function startPreviousDiscardDrag(event: React.PointerEvent<HTMLButtonElement>, tile: Tile) {
    if (!canTakeDiscard || tile.id !== humanPreviousDiscard.topTile?.id || animationLockedRef.current) {
      return;
    }

    startTableDrag(event, {
      sourceType: 'previousDiscard',
      tileId: tile.id,
      tile,
      originRackPosition: null,
      isFaceDown: false,
    });
  }

  function startRackTileDrag(event: React.PointerEvent<HTMLButtonElement>, tile: Tile, position: RackPosition) {
    if (localState.game.status === 'finished' || animationLockedRef.current) {
      return;
    }

    startTableDrag(event, {
      sourceType: 'rackTile',
      tileId: tile.id,
      tile,
      originRackPosition: position,
      isFaceDown: false,
    });
  }

  function startTableDrag(event: React.PointerEvent<HTMLButtonElement>, source: DraggedTile) {
    const start = { x: event.clientX, y: event.clientY };

    event.currentTarget.setPointerCapture(event.pointerId);
    dragSession.current = {
      pointerId: event.pointerId,
      source,
      start,
      originRect: event.currentTarget.getBoundingClientRect(),
      isActive: false,
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
  }

  function handlePointerMove(event: PointerEvent) {
    const session = dragSession.current;

    if (!session || session.pointerId !== event.pointerId) {
      return;
    }

    const current = { x: event.clientX, y: event.clientY };

    if (!session.isActive && !hasPassedDragThreshold(session.start, current)) {
      return;
    }

    if (!session.isActive) {
      dragSession.current = { ...session, isActive: true };
      setDragPreview(session.source);
      suppressClickRef.current = true;
    }

    event.preventDefault();
    movePreview(current);
    updateDropTarget(getDropTargetFromPoint(current));
  }

  function handlePointerUp(event: PointerEvent) {
    const session = dragSession.current;

    if (!session || session.pointerId !== event.pointerId) {
      return;
    }

    cleanupPointerListeners();

    if (!session.isActive) {
      dragSession.current = null;
      setDragPreview(null);
      setDragTarget({ type: 'none' });
      return;
    }

    event.preventDefault();
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);

    const target = getDropTargetFromPoint({ x: event.clientX, y: event.clientY });
    const result = resolveTableDrop({
      state: localState.game,
      humanPlayerId: humanPlayer.id,
      rackLayout: localState.rackLayout,
      source: session.source,
      target,
      reducedMotion,
    });
    const toRect = result.applied ? getTargetRect(target) ?? session.originRect : session.originRect;

    dragSession.current = null;
    setDragPreview(null);
    setDragTarget({ type: 'none' });

    if (!result.applied) {
      dispatch({ type: 'setInvalidMelds', tileIds: result.invalidTileIds ?? [], message: result.message });
    }

    runVisualMovement(result.movement, session.originRect, toRect, () => {
      if (result.applied) {
        dispatch({
          type: 'applyGame',
          game: result.game,
          rackLayout: result.rackLayout,
          showWinDialog: result.showWinDialog,
          message: result.message,
        });
      }
    });
  }

  function handlePointerCancel() {
    cancelDrag();
  }

  function cancelDrag() {
    cleanupPointerListeners();
    dragSession.current = null;
    setDragPreview(null);
    setDragTarget({ type: 'none' });
  }

  function cleanupPointerListeners() {
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerup', handlePointerUp);
    window.removeEventListener('pointercancel', handlePointerCancel);
  }

  function movePreview(position: PointerPosition) {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }

    rafRef.current = window.requestAnimationFrame(() => {
      if (previewRef.current) {
        previewRef.current.style.transform = 'translate3d(' + (position.x + 12) + 'px, ' + (position.y - 34) + 'px, 0)';
      }
    });
  }

  function updateDropTarget(target: TableDropTarget) {
    setDragTarget((current) => (areDropTargetsEqual(current, target) ? current : target));
  }

  function getDropTargetFromPoint(position: PointerPosition): TableDropTarget {
    const elements = document.elementsFromPoint(position.x, position.y) as HTMLElement[];
    const explicitTarget = elements
      .map((element) => element.closest<HTMLElement>('[data-drop-target]'))
      .find((element): element is HTMLElement => Boolean(element));

    if (explicitTarget?.dataset.dropTarget === 'discard') {
      return { type: 'discard' };
    }

    if (explicitTarget?.dataset.dropTarget === 'declareWin') {
      return { type: 'declareWin' };
    }

    const row = elements
      .map((element) => element.closest<HTMLElement>('[data-rack-row]'))
      .find((element): element is HTMLElement => Boolean(element));

    if (row) {
      return {
        type: 'rack',
        position: {
          row: Number(row.dataset.rackRow) === 0 ? 0 : 1,
          index: getRackIndexFromPoint(row, position.x),
        },
      };
    }

    return { type: 'none' };
  }

  function getTargetRect(target: TableDropTarget): DOMRect | null {
    if (target.type === 'rack') {
      const row = document.querySelector<HTMLElement>('[data-rack-row="' + target.position.row + '"]');
      return row ? createRackTargetRect(row, target.position.index) : null;
    }

    if (target.type === 'discard') {
      return document.querySelector<HTMLElement>('[data-drop-target="discard"]')?.getBoundingClientRect() ?? null;
    }

    if (target.type === 'declareWin') {
      return document.querySelector<HTMLElement>('[data-drop-target="declareWin"]')?.getBoundingClientRect() ?? null;
    }

    return null;
  }

  function runVisualMovement(movement: TileMovement | null, from: DOMRect, to: DOMRect, onComplete: () => void) {
    if (!movement) {
      onComplete();
      return;
    }

    animationLockedRef.current = true;
    setVisualMovement({ movement, from: toPlainRect(from), to: toPlainRect(to), phase: 'start' });
    window.requestAnimationFrame(() => {
      setVisualMovement({ movement, from: toPlainRect(from), to: toPlainRect(to), phase: 'moving' });
    });
    timerRef.current = window.setTimeout(() => {
      setVisualMovement(null);
      animationLockedRef.current = false;
      onComplete();
    }, movement.durationMs + 30);
  }

  function runBotTurn(botPlayerId: string) {
    if (animationLockedRef.current) {
      return;
    }

    try {
      const previousState = localState.game;
      const result = executeBotTurn(previousState, botPlayerId);
      const previousDiscardForBot = getTakeablePreviousDiscard(previousState, botPlayerId);
      const previousPlayerIdForBot = previousDiscardForBot.previousPlayerId;
      const takenTile = result.decision.draw?.source === 'previousDiscard' ? previousDiscardForBot.topTile : null;
      const discardedTile = result.decision.discard?.tileId ? result.state.discardPiles[botPlayerId]?.at(-1) ?? null : null;
      const sequence = createBotMovementSequence({
        drawSource: result.decision.draw?.source ?? null,
        takenTile,
        discardTile: discardedTile,
        declaresWin: Boolean(result.decision.discard?.declaresWin),
        reducedMotion,
      });

      runBotMovementSequence(sequence, botPlayerId, previousPlayerIdForBot, () => {
        dispatch({
          type: 'applyGame',
          game: result.state,
          rackLayout: createRackLayout(getHumanPlayer(result.state).hand, localState.rackLayout),
          botDecision: result.decision,
          showWinDialog: Boolean(result.state.result) || localState.showWinDialog,
          message: null,
        });
      });
    } catch (error) {
      dispatch({ type: 'setMessage', message: error instanceof Error ? error.message : 'Der Bot-Zug konnte nicht ausgeführt werden.' });
    }
  }

  function runBotMovementSequence(sequence: readonly TileMovement[], botPlayerId: string, previousPlayerIdForBot: string, onComplete: () => void) {
    const [movement, ...rest] = sequence;

    if (!movement) {
      onComplete();
      return;
    }

    runVisualMovement(
      movement,
      getBotMovementSourceRect(movement, botPlayerId, previousPlayerIdForBot),
      getBotMovementTargetRect(movement, botPlayerId),
      () => runBotMovementSequence(rest, botPlayerId, previousPlayerIdForBot, onComplete),
    );
  }

  function getBotMovementSourceRect(movement: TileMovement, botPlayerId: string, previousPlayerIdForBot: string): DOMRect {
    if (movement.sourceType === 'drawPile') {
      return document.querySelector<HTMLElement>('[data-testid="table-draw-pile"]')?.getBoundingClientRect() ?? document.body.getBoundingClientRect();
    }

    if (movement.sourceType === 'previousDiscard') {
      return document.querySelector<HTMLElement>('[data-player-seat="' + previousPlayerIdForBot + '"]')?.getBoundingClientRect() ?? document.body.getBoundingClientRect();
    }

    return document.querySelector<HTMLElement>('[data-player-seat="' + botPlayerId + '"]')?.getBoundingClientRect() ?? document.body.getBoundingClientRect();
  }

  function getBotMovementTargetRect(_movement: TileMovement, botPlayerId: string): DOMRect {
    return document.querySelector<HTMLElement>('[data-player-seat="' + botPlayerId + '"]')?.getBoundingClientRect() ?? document.body.getBoundingClientRect();
  }

  function clearRuntimeEffects() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    setVisualMovement(null);
    animationLockedRef.current = false;
  }

  return (
    <div className="okey-page-shell okey-game-screen">
      <div className="okey-game-topbar">
        <div className="flex min-w-0 items-center gap-2">
          <Link className="okey-button-ghost inline-flex min-h-9 items-center justify-center px-3 py-1.5 text-xs" href="/">
            Zurueck
          </Link>
          <button
            type="button"
            className="okey-button-secondary min-h-9 px-3 py-1.5 text-xs"
            onClick={() => dispatchSafely({ type: 'newGame' })}
          >
            {de.common.newGame}
          </button>
        </div>
        <CompactLocalStatus state={localState.game} actionHint={actionHint} />
        <DifficultySelector
          value={localState.nextBotDifficulty}
          onChange={(difficulty) => dispatchSafely({ type: 'setBotDifficulty', difficulty })}
        />
      </div>
      <div className="okey-game-table-wrap">
        <GameTable
          state={localState.game}
          humanPlayer={humanPlayer}
          sortedHumanTiles={sortedHumanTiles}
          selectedTileId={localState.selectedTileId}
          canDraw={canDraw}
          canTakeDiscard={canTakeDiscard}
          canDropRackTile={canDropRackTile}
          previousPlayerId={previousPlayerId}
          onDraw={() => dispatchClickAlternative({ type: 'drawTile' })}
          onTakeDiscard={() => dispatchClickAlternative({ type: 'takeDiscard' })}
          onStartDrawDrag={startDrawPileDrag}
          onStartDiscardDrag={startPreviousDiscardDrag}
          activeDropTarget={dragTarget}
          humanRack={
            <TileRack
              tiles={sortedHumanTiles}
              selectedTileId={localState.selectedTileId}
              disabled={localState.game.status === 'finished'}
              invalidTileIds={localState.invalidMeldTileIds}
              layout={localState.rackLayout}
              onSelect={(tileId) => dispatchSafely({ type: 'selectTile', tileId })}
              onLayoutChange={(layout) => dispatchSafely({ type: 'setRackLayout', layout })}
              onStartTileDrag={startRackTileDrag}
            />
          }
        />
      </div>
      <div className="okey-game-actionbar">
        <GameControls
          phase={localState.game.phase}
          isHumanTurn={isHumanTurn}
          isOpponentTurn={Boolean(activePlayer?.isBot)}
          hasSelectedTile={Boolean(localState.selectedTileId)}
          canTakeDiscard={canTakeDiscard}
          onDraw={() => dispatchClickAlternative({ type: 'drawTile' })}
          onTakeDiscard={() => dispatchClickAlternative({ type: 'takeDiscard' })}
          onDiscard={() => dispatchClickAlternative({ type: 'discardSelected' })}
          onDeclareWin={() => dispatchClickAlternative({ type: 'declareWin' })}
          onCheckHand={() => dispatchSafely({ type: 'checkHand' })}
          onSortByColor={() => dispatchSafely({ type: 'sortByColor' })}
          onSortByNumber={() => dispatchSafely({ type: 'sortByNumber' })}
          onLoadStandardWinHand={() => dispatchSafely({ type: 'loadStandardWinHand' })}
          onDevelopmentTurn={() => dispatchSafely({ type: 'developmentTurn' })}
          onNewGame={() => dispatchSafely({ type: 'newGame' })}
        />
        <div className="okey-game-feedback">
          <BotAnalysis decision={localState.botDecision} activePlayerName={activePlayer?.isBot ? activePlayer.name : null} />
        </div>
      </div>
      <GameMessage message={localState.message} />
      {localState.game.result && localState.showWinDialog ? (
        <WinDialog
          result={localState.game.result}
          players={localState.game.players}
          onClose={() => dispatchSafely({ type: 'closeWinDialog' })}
          onNewGame={() => dispatchSafely({ type: 'newGame' })}
        />
      ) : null}
      {dragPreview ? <DragPreview draggedTile={dragPreview} refCallback={(element) => (previewRef.current = element)} /> : null}
      {visualMovement ? <MovementOverlay visualMovement={visualMovement} /> : null}
    </div>
  );
}

function localGameReducer(state: LocalGameState, action: LocalGameAction): LocalGameState {
  try {
    switch (action.type) {
      case 'newGame':
        return createLocalGameState(Math.floor(Math.random() * 1_000_000_000), state.nextBotDifficulty);
      case 'applyGame':
        return {
          ...state,
          game: action.game,
          rackLayout: action.rackLayout,
          botDecision: action.botDecision === undefined ? state.botDecision : action.botDecision,
          selectedTileId: null,
          showWinDialog: action.showWinDialog ?? state.showWinDialog,
          message: action.message ?? null,
          invalidMeldTileIds: [],
        };
      case 'setMessage':
        return {
          ...state,
          message: action.message,
        };
      case 'setInvalidMelds':
        return {
          ...state,
          invalidMeldTileIds: action.tileIds,
          message: action.message,
        };
      case 'loadStandardWinHand':
        return createLocalGameStateWithHand(createStandardWinTestHand(), state.nextBotDifficulty);
      case 'selectTile':
        return {
          ...state,
          selectedTileId: state.selectedTileId === action.tileId ? null : action.tileId,
          message: null,
          invalidMeldTileIds: [],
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
          ...withGame(
            state,
            discardTileAndDeclareVisibleWin(
              state.game,
              state.game.activePlayerId,
              state.selectedTileId,
              removeTileFromRack(state.rackLayout, state.selectedTileId),
            ),
          ),
          selectedTileId: null,
          showWinDialog: true,
          message: null,
          invalidMeldTileIds: [],
        };
      case 'checkHand':
        return {
          ...state,
          message: getHandCheckMessage(state),
        };
      case 'sortByColor':
        return { ...state, sortMode: 'color', rackLayout: createRackLayout(sortTilesForDisplay(getHumanPlayer(state.game).hand, 'color')), message: null, invalidMeldTileIds: [] };
      case 'sortByNumber':
        return { ...state, sortMode: 'number', rackLayout: createRackLayout(sortTilesForDisplay(getHumanPlayer(state.game).hand, 'number')), message: null, invalidMeldTileIds: [] };
      case 'setRackLayout':
        return { ...state, sortMode: 'dealt', rackLayout: action.layout, message: null, invalidMeldTileIds: [] };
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
      invalidMeldTileIds:
        error instanceof InvalidVisibleWinningArrangementError
          ? error.validation.invalidGroups.flatMap((group) => group.group.tileIds)
          : state.invalidMeldTileIds,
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
    invalidMeldTileIds: [],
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
    rackLayout: createGroupedTestRackLayout(hand),
    message: 'Kontrollierte Testhand geladen. Wähle den letzten Stein und melde den Gewinn.',
    botDecision: null,
    nextBotDifficulty: difficulty,
    showWinDialog: false,
    invalidMeldTileIds: [],
  };
}

function createPlayers(difficulty: BotDifficulty): readonly Player[] {
  return [
    { id: 'human', name: 'Du', seatIndex: 0, playerType: 'human', isBot: false, hand: [] },
    { id: 'opponent-right', name: 'Leyla', seatIndex: 1, playerType: 'bot', isBot: true, botDifficulty: difficulty, hand: [] },
    { id: 'opponent-top', name: 'Emir', seatIndex: 2, playerType: 'bot', isBot: true, botDifficulty: difficulty, hand: [] },
    { id: 'opponent-left', name: 'Mira', seatIndex: 3, playerType: 'bot', isBot: true, botDifficulty: difficulty, hand: [] },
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

function isTile(tile: Tile | null): tile is Tile {
  return Boolean(tile);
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
    const visibleValidation =
      state.selectedTileId && humanPlayer.hand.length === 15
        ? validateVisibleWinningArrangement(handToCheck, removeTileFromRack(state.rackLayout, state.selectedTileId), state.game.okeyTile)
        : null;

    if (visibleValidation && !visibleValidation.isValid) {
      return de.game.visibleHandInvalid;
    }

    if (!arrangement) {
      return de.game.handCheckNoWin;
    }

    return de.game.handCheckStandard;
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

function createGroupedTestRackLayout(hand: readonly Tile[]): RackLayout {
  if (hand.length !== 15) {
    return createRackLayout(hand);
  }

  return {
    rows: [hand.slice(0, 10).map((tile) => tile.id), hand.slice(10).map((tile) => tile.id)],
    groupBoundaries: [[3, 6], [4]],
  };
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

function CompactLocalStatus({ state, actionHint }: Readonly<{ state: GameState; actionHint: string }>) {
  return (
    <section className="okey-compact-status" aria-label="Spielstatus">
      <div className="min-w-0">
        <p className="okey-eyebrow">Lokales Spiel</p>
        <p className="truncate text-sm font-black text-[#23180f]">{de.game.phases[state.phase]}</p>
      </div>
      <span>Zug {state.turnNumber}</span>
      <span>Joker {getOkeyLabel(state.okeyTile)}</span>
      <p className="min-w-0 truncate text-xs font-semibold text-[#72573d]">{actionHint}</p>
    </section>
  );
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
    <section className="okey-card okey-difficulty-card rounded-2xl p-3" aria-label={de.game.botDifficulty}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="okey-eyebrow">{de.game.botDifficulty}</div>
          <div className="text-xs font-semibold text-[#72573d]">{de.game.nextGameDifficulty}</div>
        </div>
        <div className="inline-grid grid-cols-3 rounded-xl border border-[#7a4b25]/15 bg-[#fffaf0] p-1 shadow-inner">
          {options.map((difficulty) => (
            <button
              key={difficulty}
              type="button"
              className={[
                'rounded-lg px-3 py-2 text-xs font-black outline-none transition focus-visible:ring-4 focus-visible:ring-[#20b9a7]/35',
                value === difficulty ? 'bg-[#07523f] text-[#fff8ea] shadow-sm' : 'text-[#72573d] hover:bg-white',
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
    <details className="okey-card rounded-2xl p-3 text-sm">
      <summary className="cursor-pointer font-black text-[#3b2415]">{de.game.botAnalysis}</summary>
      <div className="mt-3 grid gap-2 font-semibold text-[#72573d]">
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

function DragPreview({
  draggedTile,
  refCallback,
}: Readonly<{
  draggedTile: DraggedTile;
  refCallback: (element: HTMLDivElement | null) => void;
}>) {
  return (
    <div
      ref={refCallback}
      className="pointer-events-none fixed left-0 top-0 z-50 opacity-95 drop-shadow-2xl"
      style={{ transform: 'translate3d(-9999px, -9999px, 0)' }}
      aria-hidden="true"
    >
      {draggedTile.isFaceDown || !draggedTile.tile ? <TileBack /> : <TileView tile={draggedTile.tile} />}
    </div>
  );
}

function MovementOverlay({ visualMovement }: Readonly<{ visualMovement: VisualMovement }>) {
  const { from, to, movement, phase } = visualMovement;
  const transform =
    phase === 'moving'
      ? 'translate3d(' + to.x + 'px, ' + to.y + 'px, 0)'
      : 'translate3d(' + from.x + 'px, ' + from.y + 'px, 0)';

  return (
    <div
      className="pointer-events-none fixed left-0 top-0 z-40 drop-shadow-2xl"
      style={{
        width: from.width,
        height: from.height,
        transform,
        transition: 'transform ' + movement.durationMs + 'ms ease, opacity ' + movement.durationMs + 'ms ease',
      }}
      aria-hidden="true"
    >
      {movement.isFaceDown || !movement.tile ? <TileBack /> : <TileView tile={movement.tile} />}
    </div>
  );
}

function usePrefersReducedMotion(): boolean {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setReducedMotion(mediaQuery.matches);

    updatePreference();
    mediaQuery.addEventListener('change', updatePreference);

    return () => mediaQuery.removeEventListener('change', updatePreference);
  }, []);

  return reducedMotion;
}

function getRackIndexFromPoint(row: HTMLElement, x: number): number {
  const slotElements = [...row.querySelectorAll<HTMLElement>('[data-rack-slot]')];

  for (const [index, slotElement] of slotElements.entries()) {
    const rect = slotElement.getBoundingClientRect();

    if (x <= rect.right) {
      return index;
    }
  }

  return Math.max(0, slotElements.length - 1);
}

function createRackTargetRect(row: HTMLElement, index: number): DOMRect {
  const tileElements = [...row.querySelectorAll<HTMLElement>('[data-tile-id]')];
  const rowRect = row.getBoundingClientRect();
  const reference = tileElements[Math.min(index, Math.max(0, tileElements.length - 1))];
  const referenceRect = reference?.getBoundingClientRect();
  const width = referenceRect?.width ?? 56;
  const height = referenceRect?.height ?? 80;
  const left =
    referenceRect && index < tileElements.length
      ? referenceRect.left
      : referenceRect
        ? referenceRect.right + 8
        : rowRect.left;

  return DOMRect.fromRect({
    x: left,
    y: referenceRect?.top ?? rowRect.top,
    width,
    height,
  });
}

function toPlainRect(rect: DOMRect): PlainRect {
  return {
    x: rect.left,
    y: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

function areDropTargetsEqual(left: TableDropTarget, right: TableDropTarget): boolean {
  if (left.type !== right.type) {
    return false;
  }

  if (left.type === 'rack' && right.type === 'rack') {
    return left.position.row === right.position.row && left.position.index === right.position.index;
  }

  return true;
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
