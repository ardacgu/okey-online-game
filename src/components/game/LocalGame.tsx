'use client';

import Link from 'next/link';
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { executeDevelopmentTurn } from '@/bots/development-turn';
import { executeBotTurn, type BotTurnDecision, type ExecutedBotTurn } from '@/bots/strategy';
import { de } from '@/i18n/de';
import { appendBotDebugLog, createBotDebugLogEntry, type BotDebugLogEntry } from '@/lib/bot-debug';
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
import {
  clearLocalGameSession,
  createInitialLocalRackLayout,
  createRandomLocalGame,
  loadLocalGameSession,
  saveLocalGameSession,
  type LocalSortMode,
} from '@/lib/local-game-session';
import {
  createPreparedLocalBotTurn,
  createLocalBotThinkingTimer,
  getLocalBotThinkingPlayerId,
  isLocalBotTurnStillCurrent,
  resolveLocalBotTurnResolution,
  type LocalBotWorkerResponse,
  type LocalBotWorkerStatus,
  type LocalBotThinkingTimer,
  type PreparedLocalBotTurn,
} from '@/lib/local-bot-thinking';
import { findNearestRackPosition, type RectLike, type RackRowGeometry } from '@/lib/rack-drop-target';
import {
  areTableDropTargetsEqual,
  hasPassedDragThreshold,
  resolveTableDrop,
  type DraggedTile,
  type PointerPosition,
  type TableDropTarget,
  type TileMovement,
} from '@/lib/table-interaction';
import { GameControls } from './GameControls';
import { BotDebugOverlay } from './BotDebugOverlay';
import { GameMessage } from './GameMessage';
import { GameTable } from './GameTable';
import { TileBack } from './TileBack';
import { TileRack } from './TileRack';
import { TileView } from './TileView';
import { WinDialog } from './WinDialog';
import { MobileGameModePrompt } from './MobileGameModePrompt';
import { useMobileDebug } from '@/components/debug/use-mobile-debug';
import { LOCAL_MOBILE_GAME_MODE_INTENT, setTileDragging } from '@/lib/mobile-game-mode';

type SortMode = LocalSortMode;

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
  isInitialized: boolean;
}>;

type LocalGameAction =
  | { type: 'newGame' }
  | { type: 'restorePreferences'; difficulty: BotDifficulty }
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

type LocalBotTimingMeasurement = {
  playerName: string;
  difficulty: BotDifficulty;
  thinkingStartedAt: number;
  deadlineAt: number | null;
  computeStartedAt: number | null;
  computeEndedAt: number | null;
  computeDurationMs: number | null;
  prepared: boolean;
  fallback: boolean;
  workerAvailable: boolean;
  workerComputeMs: number | null;
  mainThreadFallback: boolean;
};

type ScheduledLocalBotTimer = LocalBotThinkingTimer & Readonly<{
  timeoutId: number | null;
  preparationTimeoutId: number | null;
  startFrameId: number | null;
  workerStatus: LocalBotWorkerStatus | 'fallback';
  deadlineReached: boolean;
}>;

type ActiveLocalBotWorker = Readonly<{
  worker: Worker;
  turnKey: string;
}>;

export function LocalGame({ botDebugEnabled = false }: Readonly<{ botDebugEnabled?: boolean }>) {
  const [localState, dispatch] = useReducer(localGameReducer, undefined, createLocalGamePlaceholderState);
  const [dragTarget, setDragTarget] = useState<TableDropTarget>({ type: 'none' });
  const [dragPreview, setDragPreview] = useState<DraggedTile | null>(null);
  const [visualMovement, setVisualMovement] = useState<VisualMovement | null>(null);
  const [botThinking, setBotThinking] = useState<LocalBotThinkingTimer | null>(null);
  const [botDebugLog, setBotDebugLog] = useState<readonly BotDebugLogEntry[]>([]);
  const [mobileLandscapeMode, setMobileLandscapeMode] = useState(false);
  const [autoStartMobileMode] = useState(() => {
    if (typeof window === 'undefined') {
      return false;
    }

    try {
      const shouldStart = window.sessionStorage.getItem(LOCAL_MOBILE_GAME_MODE_INTENT) === '1';

      if (shouldStart) {
        window.sessionStorage.removeItem(LOCAL_MOBILE_GAME_MODE_INTENT);
      }

      return shouldStart;
    } catch {
      return false;
    }
  });
  const dragSession = useRef<DragSession | null>(null);
  const gameRootRef = useRef<HTMLDivElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const rackGeometryRef = useRef<RackRowGeometry[] | null>(null);
  const rafRef = useRef<number | null>(null);
  const visualTimerRef = useRef<number | null>(null);
  const botTimerRef = useRef<ScheduledLocalBotTimer | null>(null);
  const preparedBotTurnRef = useRef<PreparedLocalBotTurn<ExecutedBotTurn> | null>(null);
  const botWorkerRef = useRef<ActiveLocalBotWorker | null>(null);
  const botTimingRef = useRef(new Map<string, LocalBotTimingMeasurement>());
  const latestStateRef = useRef(localState);
  const suppressClickRef = useRef(false);
  const animationLockedRef = useRef(false);
  const reducedMotion = usePrefersReducedMotion();
  const mobileDebug = useMobileDebug();
  const { markMounted } = mobileDebug;

  useEffect(() => {
    markMounted('localGame', 'LocalGame mounted: yes');
  }, [markMounted]);

  useEffect(() => {
    if (localState.isInitialized) {
      logLocalGameLifecycle('LOCAL_GAME_STATE_CREATED', {
        path: window.location.pathname,
        revision: localState.game.revision,
      });
    }
  }, [localState.game.revision, localState.isInitialized]);

  const humanPlayer = localState.game.players.find((player) => !player.isBot) ?? localState.game.players[0];
  const activePlayer = localState.game.players.find((player) => player.id === localState.game.activePlayerId);
  const sortedHumanTiles = useMemo(() => getRackTiles(createRackLayout(humanPlayer.hand, localState.rackLayout), humanPlayer.hand).flat().filter(isTile), [
    humanPlayer.hand,
    localState.rackLayout,
  ]);
  const humanPreviousDiscard = getTakeablePreviousDiscard(localState.game, humanPlayer.id);
  const previousPlayerId = humanPreviousDiscard.previousPlayerId;
  const isHumanTurn = localState.isInitialized && localState.game.activePlayerId === humanPlayer.id;
  const canDraw = isHumanTurn && localState.game.phase === 'waitingForDraw';
  const canTakeDiscard = canDraw && humanPreviousDiscard.canTake;
  const canDropRackTile = isHumanTurn && localState.game.phase === 'waitingForDiscard';

  function logBotTiming(timer: LocalBotThinkingTimer, event: string, details: Record<string, unknown> = {}) {
    if (process.env.NODE_ENV !== 'development') {
      return;
    }

    const measurement = botTimingRef.current.get(timer.turnKey);

    console.info('[bot-timing]', {
      event,
      turnKey: timer.turnKey,
      playerId: timer.playerId,
      playerName: measurement?.playerName,
      difficulty: measurement?.difficulty,
      ...details,
    });
  }

  function logLocalGameLifecycle(event: string, details: Record<string, unknown> = {}) {
    if (process.env.NODE_ENV !== 'development') {
      return;
    }

    console.info(event, details);
  }

  function startBotComputation(timer: LocalBotThinkingTimer) {
    const measurement = botTimingRef.current.get(timer.turnKey);

    if (!measurement) {
      return;
    }

    measurement.computeStartedAt = Date.now();
    measurement.fallback = true;
    measurement.mainThreadFallback = true;
    logBotTiming(timer, 'main-thread-fallback-start', { at: measurement.computeStartedAt });
  }

  function endBotComputation(timer: LocalBotThinkingTimer) {
    const measurement = botTimingRef.current.get(timer.turnKey);

    if (!measurement || measurement.computeStartedAt === null) {
      return;
    }

    measurement.computeEndedAt = Date.now();
    measurement.computeDurationMs = measurement.computeEndedAt - measurement.computeStartedAt;
    logBotTiming(timer, 'main-thread-fallback-end', {
      at: measurement.computeEndedAt,
      durationMs: measurement.computeDurationMs,
    });
  }

  function logBotTurnApplied(timer: LocalBotThinkingTimer, prepared: boolean) {
    const measurement = botTimingRef.current.get(timer.turnKey);

    if (!measurement) {
      return;
    }

    const appliedAt = Date.now();
    measurement.prepared = prepared;
    const afterDeadlineDelayMs = measurement.deadlineAt === null ? null : appliedAt - measurement.deadlineAt;

    logBotTiming(timer, 'applied', {
      thinkingMs: timer.delayMs,
      thinkingStartedAt: measurement.thinkingStartedAt,
      deadlineAt: measurement.deadlineAt,
      appliedAt,
      computeMs: measurement.computeDurationMs,
      workerAvailable: measurement.workerAvailable,
      workerComputeMs: measurement.workerComputeMs,
      afterDeadlineDelayMs,
      prepared,
      fallback: measurement.fallback,
      mainThreadFallback: measurement.mainThreadFallback,
    });
    botTimingRef.current.delete(timer.turnKey);
  }

  function dispatchSafely(action: LocalGameAction) {
    if (action.type === 'newGame') {
      cancelDrag();
      clearRuntimeEffects();
      clearLocalGameSession(window.sessionStorage);
      if (botDebugEnabled) {
        setBotDebugLog([]);
      }
    }

    dispatch(action);
  }

  function startLocalGameFromPanel() {
    try {
      logLocalGameLifecycle('LOCAL_GAME_START_CLICKED', {
        path: window.location.pathname,
      });
      dispatchSafely({ type: 'newGame' });
    } catch (error) {
      logLocalGameLifecycle('LOCAL_GAME_START_FAILED', {
        message: error instanceof Error ? error.message : String(error),
      });
      dispatch({ type: 'setMessage', message: de.game.localStartFailed });
    }
  }

  function handleLocalHomeNavigation(source: string) {
    logLocalGameLifecycle('LOCAL_GAME_REDIRECT_HOME', {
      source,
      path: window.location.pathname,
    });
  }

  function reportTileTouchStart(event: React.TouchEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;

    if (target.closest('[data-testid="tile-button"]')) {
      mobileDebug.record('Tile touchstart reached');
    }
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

    mobileDebug.record('Tile React pointerdown reached: draw pile');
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

    mobileDebug.record('Tile React pointerdown reached: discard');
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

    mobileDebug.record('Tile React pointerdown reached: rack tile');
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

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Safari can reject pointer capture after an interrupted touch; window listeners still receive the drag.
    }
    dragSession.current = {
      pointerId: event.pointerId,
      source,
      start,
      originRect: event.currentTarget.getBoundingClientRect(),
      isActive: false,
    };
    mobileDebug.record('Drag start reached: ' + source.sourceType);
    rackGeometryRef.current = getRackRowGeometries();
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
      setTileDragging(true, document.body, gameRootRef.current);
      setDragPreview(session.source);
      suppressClickRef.current = true;
      mobileDebug.record('Drag threshold reached');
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
      rackGeometryRef.current = null;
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
    mobileDebug.record('Drop reached: ' + target.type);
    rackGeometryRef.current = null;
    const result = resolveTableDrop({
      state: localState.game,
      humanPlayerId: humanPlayer.id,
      rackLayout: localState.rackLayout,
      source: session.source,
      target,
      reducedMotion,
    });
    const targetRect = result.applied ? getTargetRect(target) : null;
    const toRect = targetRect ? createCenteredMovementRect(targetRect, session.originRect) : session.originRect;

    dragSession.current = null;
    setTileDragging(false, document.body, gameRootRef.current);
    setDragPreview(null);
    setDragTarget({ type: 'none' });

    if (!result.applied) {
      mobileDebug.record('Lokal: Drop ungültig');
      dispatch({ type: 'setInvalidMelds', tileIds: result.invalidTileIds ?? [], message: result.message });
    } else {
      mobileDebug.record('Lokal: Drop ausgeführt');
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
    setTileDragging(false, document.body, gameRootRef.current);
    rackGeometryRef.current = null;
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
    setDragTarget((current) => (areTableDropTargetsEqual(current, target) ? current : target));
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

    const rackPosition = findNearestRackPosition(position, rackGeometryRef.current ?? getRackRowGeometries());

    if (rackPosition) {
      return {
        type: 'rack',
        position: rackPosition,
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
      return document.querySelector<HTMLElement>('[data-discard-zone="discard"]')?.getBoundingClientRect() ?? document.querySelector<HTMLElement>('[data-drop-target="discard"]')?.getBoundingClientRect() ?? null;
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
    visualTimerRef.current = window.setTimeout(() => {
      setVisualMovement(null);
      animationLockedRef.current = false;
      onComplete();
    }, movement.durationMs + 30);
  }

  function terminateBotWorker(turnKey?: string) {
    const activeWorker = botWorkerRef.current;

    if (!activeWorker || (turnKey && activeWorker.turnKey !== turnKey)) {
      return;
    }

    activeWorker.worker.terminate();
    botWorkerRef.current = null;
  }

  function applyBotTurnResult(timer: LocalBotThinkingTimer, result: ExecutedBotTurn, prepared: boolean) {
    const previousLocalState = latestStateRef.current;
    const previousState = previousLocalState.game;

    logBotTurnApplied(timer, prepared);
    clearBotThinkingTimer(timer.turnKey);

    if (botDebugEnabled) {
      const entry = createBotDebugLogEntry(previousState, result.decision);
      setBotDebugLog((entries) => appendBotDebugLog(entries, entry));
    }

    dispatch({
      type: 'applyGame',
      game: result.state,
      rackLayout: createRackLayout(getHumanPlayer(result.state).hand, previousLocalState.rackLayout),
      botDecision: result.decision,
      showWinDialog: shouldShowRoundResultDialog(result.state) || previousLocalState.showWinDialog,
      message: null,
    });
  }

  function runMainThreadFallback(timer: LocalBotThinkingTimer) {
    try {
      const previousLocalState = latestStateRef.current;
      const previousState = previousLocalState.game;

      if (!isLocalBotTurnStillCurrent(previousState, timer)) {
        return;
      }

      const scheduled = botTimerRef.current;

      if (!scheduled || scheduled.turnKey !== timer.turnKey) {
        return;
      }

      botTimerRef.current = { ...scheduled, workerStatus: 'fallback' };
      startBotComputation(timer);
      const result = executeBotTurn(previousState, timer.playerId);
      endBotComputation(timer);
      applyBotTurnResult(timer, result, false);
    } catch (error) {
      logBotTiming(timer, 'execute-error', { kind: 'fallback', message: error instanceof Error ? error.message : 'unknown' });
      clearBotThinkingTimer(timer.turnKey);
      dispatch({ type: 'setMessage', message: error instanceof Error ? error.message : 'Der Bot-Zug konnte nicht ausgeführt werden.' });
    }
  }

  function resolveBotTurn(timer: LocalBotThinkingTimer) {
    const previousState = latestStateRef.current.game;
    const scheduled = botTimerRef.current;

    if (!scheduled || scheduled.turnKey !== timer.turnKey) {
      return;
    }

    const workerStatus = scheduled.workerStatus === 'fallback' ? 'failed' : scheduled.workerStatus;
    const action = resolveLocalBotTurnResolution(
      previousState,
      timer,
      workerStatus,
      preparedBotTurnRef.current,
      scheduled.deadlineReached,
    );

    if (action.type === 'apply') {
      applyBotTurnResult(timer, action.result, true);
      return;
    }

    if (action.type === 'fallback') {
      runMainThreadFallback(timer);
      return;
    }

    if (action.type === 'cancel') {
      clearBotThinkingTimer(timer.turnKey);
    }
  }

  function handleWorkerResponse(timer: LocalBotThinkingTimer, response: LocalBotWorkerResponse<ExecutedBotTurn>) {
    const activeWorker = botWorkerRef.current;

    if (!activeWorker || activeWorker.turnKey !== timer.turnKey || response.turnKey !== timer.turnKey) {
      logBotTiming(timer, 'worker-result-discarded', { responseTurnKey: response.turnKey });
      return;
    }

    terminateBotWorker(timer.turnKey);
    const previousState = latestStateRef.current.game;
    const scheduled = botTimerRef.current;

    if (!scheduled || scheduled.turnKey !== timer.turnKey || !isLocalBotTurnStillCurrent(previousState, timer)) {
      logBotTiming(timer, 'worker-result-discarded', { reason: 'stale-turn' });
      return;
    }

    const measurement = botTimingRef.current.get(timer.turnKey);

    if (measurement) {
      measurement.workerComputeMs = response.computeMs;
    }

    if (response.success) {
      preparedBotTurnRef.current = createPreparedLocalBotTurn(timer, response.result);
      botTimerRef.current = { ...scheduled, workerStatus: 'ready' };
      logBotTiming(timer, 'worker-finished', { worker: true, workerComputeMs: response.computeMs });
    } else {
      botTimerRef.current = { ...scheduled, workerStatus: 'failed' };
      logBotTiming(timer, 'worker-failed', { worker: true, workerComputeMs: response.computeMs, error: response.error });
    }

    resolveBotTurn(timer);
  }

  function handleWorkerFailure(timer: LocalBotThinkingTimer, error: string) {
    terminateBotWorker(timer.turnKey);
    const scheduled = botTimerRef.current;

    if (!scheduled || scheduled.turnKey !== timer.turnKey) {
      return;
    }

    botTimerRef.current = { ...scheduled, workerStatus: 'failed' };
    logBotTiming(timer, 'worker-failed', { worker: false, error });
    resolveBotTurn(timer);
  }

  function prepareBotTurn(timer: LocalBotThinkingTimer) {
    const previousState = latestStateRef.current.game;

    if (!isLocalBotTurnStillCurrent(previousState, timer)) {
      return;
    }

    if (typeof Worker === 'undefined') {
      handleWorkerFailure(timer, 'Web Worker is unavailable.');
      return;
    }

    try {
      const worker = new Worker(new URL('../../workers/local-bot-turn.worker.ts', import.meta.url));
      botWorkerRef.current = { worker, turnKey: timer.turnKey };
      worker.onmessage = (event: MessageEvent<LocalBotWorkerResponse<ExecutedBotTurn>>) => handleWorkerResponse(timer, event.data);
      worker.onerror = () => handleWorkerFailure(timer, 'Web Worker execution failed.');
      worker.onmessageerror = () => handleWorkerFailure(timer, 'Web Worker returned an unreadable result.');
      logBotTiming(timer, 'worker-started', { worker: true });
      worker.postMessage({ game: previousState, playerId: timer.playerId, turnKey: timer.turnKey });
    } catch (error) {
      handleWorkerFailure(timer, error instanceof Error ? error.message : 'Web Worker could not be started.');
    }
  }

  function clearRuntimeEffects() {
    clearBotThinkingTimer();
    terminateBotWorker();
    preparedBotTurnRef.current = null;

    if (visualTimerRef.current !== null) {
      window.clearTimeout(visualTimerRef.current);
      visualTimerRef.current = null;
    }

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    setVisualMovement(null);
    animationLockedRef.current = false;
  }

  function clearBotThinkingTimer(turnKey?: string) {
    const scheduled = botTimerRef.current;

    if (!scheduled || (turnKey && scheduled.turnKey !== turnKey)) {
      return;
    }

    if (scheduled.timeoutId !== null) {
      window.clearTimeout(scheduled.timeoutId);
    }
    if (scheduled.preparationTimeoutId !== null) {
      window.clearTimeout(scheduled.preparationTimeoutId);
    }
    if (scheduled.startFrameId !== null) {
      window.cancelAnimationFrame(scheduled.startFrameId);
    }
    terminateBotWorker(scheduled.turnKey);
    botTimerRef.current = null;
    botTimingRef.current.delete(scheduled.turnKey);
    if (preparedBotTurnRef.current?.timer.turnKey === scheduled.turnKey) {
      preparedBotTurnRef.current = null;
    }
    setBotThinking((current) => (current?.turnKey === scheduled.turnKey ? null : current));
  }

  useEffect(() => {
    latestStateRef.current = localState;
  }, [localState]);

  useEffect(() => {
    const savedSession = loadLocalGameSession(window.sessionStorage);

    if (savedSession) {
      dispatch({ type: 'restorePreferences', difficulty: savedSession.nextBotDifficulty });
    }
  }, []);

  useEffect(() => {
    if (!localState.isInitialized) {
      return;
    }

    saveLocalGameSession(window.sessionStorage, {
      game: localState.game,
      rackLayout: localState.rackLayout,
      sortMode: localState.sortMode,
      nextBotDifficulty: localState.nextBotDifficulty,
      showWinDialog: localState.showWinDialog,
    });
  }, [localState.game, localState.rackLayout, localState.sortMode, localState.nextBotDifficulty, localState.showWinDialog, localState.isInitialized]);

  useEffect(() => {
    const thinkingPlayerId = localState.isInitialized ? getLocalBotThinkingPlayerId(localState.game, animationLockedRef.current) : null;

    if (!thinkingPlayerId) {
      clearBotThinkingTimer();
      return;
    }

    const timer = createLocalBotThinkingTimer(localState.game, thinkingPlayerId, { reducedMotion });
    const thinkingPlayer = localState.game.players.find((player) => player.id === thinkingPlayerId);

    if (process.env.NODE_ENV === 'development' && thinkingPlayer) {
      const thinkingStartedAt = Date.now();
      botTimingRef.current.set(timer.turnKey, {
        playerName: thinkingPlayer.name,
        difficulty: thinkingPlayer.botDifficulty ?? 'medium',
        thinkingStartedAt,
        deadlineAt: null,
        computeStartedAt: null,
        computeEndedAt: null,
        computeDurationMs: null,
        prepared: false,
        fallback: false,
        workerAvailable: typeof Worker !== 'undefined',
        workerComputeMs: null,
        mainThreadFallback: false,
      });
      logBotTiming(timer, 'thinking-start', { thinkingMs: timer.delayMs, at: thinkingStartedAt, workerAvailable: typeof Worker !== 'undefined' });
    }
    preparedBotTurnRef.current = null;
    botTimerRef.current = {
      ...timer,
      timeoutId: null,
      preparationTimeoutId: null,
      startFrameId: null,
      workerStatus: 'pending',
      deadlineReached: false,
    };
    setBotThinking(timer);

    const startFrameId = window.requestAnimationFrame(() => {
      const scheduled = botTimerRef.current;

      if (!scheduled || scheduled.turnKey !== timer.turnKey) {
        return;
      }

      const timeoutId = window.setTimeout(() => {
        const activeTimer = botTimerRef.current;

        if (!activeTimer || activeTimer.turnKey !== timer.turnKey) {
          return;
        }

        if (process.env.NODE_ENV === 'development') {
          const measurement = botTimingRef.current.get(timer.turnKey);

          if (measurement) {
            measurement.deadlineAt = Date.now();
            logBotTiming(timer, 'deadline', { at: measurement.deadlineAt });
          }
        }

        botTimerRef.current = { ...activeTimer, timeoutId: null, deadlineReached: true };
        resolveBotTurn(timer);
      }, timer.delayMs);
      const preparationTimeoutId = window.setTimeout(() => {
        const activeTimer = botTimerRef.current;

        if (!activeTimer || activeTimer.turnKey !== timer.turnKey) {
          return;
        }

        try {
          prepareBotTurn(timer);
        } catch {
          // The regular timeout path keeps the existing user-facing error handling as a safe fallback.
        }
      }, 0);

      botTimerRef.current = { ...scheduled, timeoutId, preparationTimeoutId, startFrameId: null };
    });

    botTimerRef.current = {
      ...timer,
      timeoutId: null,
      preparationTimeoutId: null,
      startFrameId,
      workerStatus: 'pending',
      deadlineReached: false,
    };

    return () => clearBotThinkingTimer(timer.turnKey);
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

  return (
    <div ref={gameRootRef} className="okey-page-shell okey-game-screen" onTouchStartCapture={reportTileTouchStart}>
      <MobileGameModePrompt gameRootRef={gameRootRef} onModeChange={setMobileLandscapeMode} autoStart={autoStartMobileMode} />
      <div className="okey-game-topbar okey-local-game-topbar">
        <DifficultySelector
          value={localState.nextBotDifficulty}
          onChange={(difficulty) => dispatchSafely({ type: 'setBotDifficulty', difficulty })}
        />
        <div className="okey-local-header-actions flex min-w-0 items-center gap-2">
          <Link
            className="okey-button-ghost inline-flex min-h-9 items-center justify-center px-3 py-1.5 text-xs"
            href="/"
            prefetch={false}
            onClick={() => handleLocalHomeNavigation('topbar')}
          >
            Zurueck
          </Link>
          {localState.isInitialized ? (
            <button
              type="button"
              className="okey-button-secondary min-h-9 px-3 py-1.5 text-xs"
              onClick={() => dispatchSafely({ type: 'newGame' })}
            >
              {de.common.newGame}
            </button>
          ) : null}
        </div>
      </div>
      <div className="okey-game-table-wrap">
        <GameTable
          state={localState.game}
          humanPlayer={humanPlayer}
          sortedHumanTiles={sortedHumanTiles}
          selectedTileId={localState.selectedTileId}
          botThinkingPlayerId={botThinking?.playerId ?? null}
          botThinkingDurationMs={botThinking?.delayMs}
          canDraw={canDraw}
          canTakeDiscard={canTakeDiscard}
          canDropRackTile={canDropRackTile}
          stableDiscardSize
          previousPlayerId={previousPlayerId}
          onDraw={() => dispatchClickAlternative({ type: 'drawTile' })}
          onTakeDiscard={() => dispatchClickAlternative({ type: 'takeDiscard' })}
          onStartDrawDrag={startDrawPileDrag}
          onStartDiscardDrag={startPreviousDiscardDrag}
          activeDropTarget={dragTarget}
          mobileLandscapeMode={mobileLandscapeMode}
          localLeftOpponentDiscardAlignment
          humanRack={
            <TileRack
              tiles={sortedHumanTiles}
              selectedTileId={localState.selectedTileId}
              disabled={!localState.isInitialized || localState.game.status === 'finished'}
              invalidTileIds={localState.invalidMeldTileIds}
              layout={localState.rackLayout}
              activeDropPosition={dragTarget.type === 'rack' ? dragTarget.position : null}
              onSelect={(tileId) => dispatchSafely({ type: 'selectTile', tileId })}
              onLayoutChange={(layout) => dispatchSafely({ type: 'setRackLayout', layout })}
              onStartTileDrag={startRackTileDrag}
            />
          }
        />
      </div>
      {!localState.isInitialized ? (
        <section className="okey-local-start-panel" aria-labelledby="local-start-title">
          <p className="okey-eyebrow">{de.game.localTitle}</p>
          <h1 id="local-start-title">{de.game.localStartTitle}</h1>
          <p>{de.game.localStartText}</p>
          <div className="okey-local-start-actions">
            <button type="button" className="okey-button px-5 py-3 text-sm" onClick={startLocalGameFromPanel}>
              {de.game.localStartConfirm}
            </button>
            <Link
              className="okey-button-ghost inline-flex min-h-11 items-center justify-center px-4 py-2 text-sm"
              href="/"
              prefetch={false}
              onClick={() => handleLocalHomeNavigation('start-panel')}
            >
              {de.game.localStartBack}
            </Link>
          </div>
        </section>
      ) : null}
      {botDebugEnabled ? <BotDebugOverlay players={localState.game.players} entries={botDebugLog} /> : null}
      {localState.isInitialized ? (
        <div className="sr-only">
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
        </div>
      ) : null}
      <GameMessage message={localState.message} />
      {shouldShowRoundResultDialog(localState.game) && localState.showWinDialog ? (
        <WinDialog
          result={localState.game.result}
          finishReason={localState.game.finishReason}
          players={localState.game.players}
          onClose={() => dispatchSafely({ type: 'closeWinDialog' })}
          onNewGame={() => dispatchSafely({ type: 'newGame' })}
          closeHref="/"
          closeLabel={de.common.backToHome}
          newGameLabel="Neue Partie starten"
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
        return createLocalGameState(state.nextBotDifficulty);
      case 'restorePreferences':
        return {
          ...state,
          game: createLocalPreviewGameState(action.difficulty),
          nextBotDifficulty: action.difficulty,
        };
      case 'applyGame':
        return {
          ...state,
          game: action.game,
          rackLayout: action.rackLayout,
          botDecision: action.botDecision === undefined ? state.botDecision : action.botDecision,
          selectedTileId: null,
          showWinDialog: shouldShowRoundResultDialog(action.game) || Boolean(action.showWinDialog) || state.showWinDialog,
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
        return { ...createLocalGameStateWithHand(createStandardWinTestHand(), state.nextBotDifficulty), isInitialized: true };
      case 'selectTile':
        return {
          ...state,
          selectedTileId: state.selectedTileId === action.tileId ? null : action.tileId,
          message: null,
          invalidMeldTileIds: [],
        };
      case 'drawTile': {
        const game = drawTileFromPile(state.game, state.game.activePlayerId);

        return {
          ...state,
          ...withGame(state, game),
          selectedTileId: null,
          showWinDialog: shouldShowRoundResultDialog(game) || state.showWinDialog,
          message: null,
        };
      }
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
        return {
          ...state,
          game: state.isInitialized ? state.game : createLocalPreviewGameState(action.difficulty),
          nextBotDifficulty: action.difficulty,
        };
      case 'botTurn': {
        const result = executeBotTurn(state.game, state.game.activePlayerId);

        return {
          ...state,
          ...withGame(state, result.state),
          botDecision: result.decision,
          selectedTileId: null,
          showWinDialog: shouldShowRoundResultDialog(result.state) || state.showWinDialog,
          message: null,
        };
      }
      case 'developmentTurn': {
        const game = executeDevelopmentTurn(state.game);

        return {
          ...state,
          ...withGame(state, game),
          selectedTileId: null,
          showWinDialog: shouldShowRoundResultDialog(game) || state.showWinDialog,
          message: null,
        };
      }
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

function createLocalGamePlaceholderState(): LocalGameState {
  return {
    game: createLocalPreviewGameState('medium'),
    selectedTileId: null,
    sortMode: 'dealt',
    rackLayout: createRackLayout([]),
    message: null,
    botDecision: null,
    nextBotDifficulty: 'medium',
    showWinDialog: false,
    invalidMeldTileIds: [],
    isInitialized: false,
  };
}

function createLocalPreviewGameState(difficulty: BotDifficulty): GameState {
  const players = createPlayers(difficulty);
  const indicatorTile: IndicatorTile = {
    id: 'local-preview-indicator-red-1',
    kind: 'number',
    color: 'red',
    number: 1,
    copy: 1,
  };

  return {
    phase: 'waitingForDraw',
    status: 'active',
    players,
    drawPile: [],
    discardPiles: Object.fromEntries(players.map((player) => [player.id, []])),
    indicatorTile,
    okeyTile: { color: 'red', number: 2 },
    activePlayerId: '',
    startingPlayerId: '',
    turnNumber: 0,
    revision: 0,
    finishReason: null,
    result: null,
    lastAction: {
      type: 'initialDeal',
      playerId: null,
      tileId: null,
      turnNumber: 0,
      message: 'Das lokale Spiel wurde noch nicht gestartet.',
    },
  };
}

function createLocalGameState(difficulty: BotDifficulty = 'medium', random: () => number = Math.random): LocalGameState {
  const game = createRandomLocalGame(createPlayers(difficulty), random);
  const rackLayout = createInitialLocalRackLayout(game);

  return {
    game,
    selectedTileId: null,
    sortMode: 'dealt',
    rackLayout,
    message: null,
    botDecision: null,
    nextBotDifficulty: difficulty,
    showWinDialog: false,
    invalidMeldTileIds: [],
    isInitialized: true,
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
    isInitialized: true,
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

function shouldShowRoundResultDialog(game: GameState): boolean {
  return game.status === 'finished' && (Boolean(game.result) || game.finishReason === 'drawPileEmpty');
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

function createRackTargetRect(row: HTMLElement, index: number): DOMRect {
  const slot = row.querySelector<HTMLElement>('[data-rack-slot-index="' + index + '"]');
  const slotRect = slot?.getBoundingClientRect();

  if (slotRect) {
    return slotRect;
  }

  return row.getBoundingClientRect();
}

function createCenteredMovementRect(target: DOMRect, source: DOMRect): DOMRect {
  return DOMRect.fromRect({
    x: target.left + Math.max(0, target.width - source.width) / 2,
    y: target.top + Math.max(0, target.height - source.height) / 2,
    width: source.width,
    height: source.height,
  });
}

function getRackRowGeometries(): RackRowGeometry[] {
  return [...document.querySelectorAll<HTMLElement>('[data-rack-row]')].map((rowElement) => {
    const row = Number(rowElement.dataset.rackRow) === 0 ? 0 : 1;

    return {
      row,
      rect: toRectLike(rowElement.getBoundingClientRect()),
      slots: [...rowElement.querySelectorAll<HTMLElement>('[data-rack-slot]')].map((slotElement) => ({
        row,
        index: Number(slotElement.dataset.rackSlotIndex),
        rect: toRectLike(slotElement.getBoundingClientRect()),
      })),
    };
  });
}

function toRectLike(rect: DOMRect): RectLike {
  return {
    left: rect.left,
    right: rect.right,
    top: rect.top,
    bottom: rect.bottom,
  };
}

function toPlainRect(rect: DOMRect): PlainRect {
  return {
    x: rect.left,
    y: rect.top,
    width: rect.width,
    height: rect.height,
  };
}
