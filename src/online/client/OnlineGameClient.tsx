'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRackLayout, getRackTileIds, moveTileInRack, normalizeRackLayout, removeTileFromRack, type RackLayout, type RackPosition } from '@/lib/rack-layout';
import { findNearestRackPosition, type RectLike, type RackRowGeometry } from '@/lib/rack-drop-target';
import { areTableDropTargetsEqual, hasPassedDragThreshold, type DraggedTile, type PointerPosition, type TableDropTarget } from '@/lib/table-interaction';
import { GameTable } from '@/components/game/GameTable';
import { TileRack } from '@/components/game/TileRack';
import { TileView } from '@/components/game/TileView';
import { WinDialog } from '@/components/game/WinDialog';
import { MobileGameModePrompt } from '@/components/game/MobileGameModePrompt';
import type { GameState, Player, Tile } from '@/types/game';
import type { PlayerGameView, PlayerGameViewResponse, PrivatePlayerView } from '../domain/types';
import { onlineAuthHeaders, readOnlineIdentity, type OnlineClientIdentity } from './online-auth-client';
import {
  hasRequiredOnlineCommandTileId,
  resolveOnlineDragCommand,
  resolveOnlineMobileSourceTapCommand,
  resolveOnlineRackTileDragAction,
  shouldDeferOnlineRefetchDuringDrag,
  shouldSuppressClickAfterOnlineDrag,
} from './online-table-drag';
import { useOnlineRealtime } from './useOnlineRealtime';
import { formatOnlineErrorMessage } from './online-error-message';
import { createOnlineCommandId } from './online-command-id';
import { useMobileDebug } from '@/components/debug/use-mobile-debug';
import { setTileDragging } from '@/lib/mobile-game-mode';
import { OnlineGameRewardNotice } from './OnlineGameRewardNotice';
import {
  canViewerSendOnlineTurnTimerCommand,
  classifyOnlineTurnTimerFailure,
  createOnlineTurnTimerCommandKey,
  getOnlineTurnTimerRetryDelayMs,
  isOnlineTurnTimerCommandCurrent,
  OnlineApiResponseError,
  type OnlineTurnTimerCommandSnapshot,
} from './online-turn-timer-recovery';

type CommandType = 'drawFromPile' | 'takePreviousDiscard' | 'discardTile' | 'discardAndDeclareWin';

type DragSession = Readonly<{
  pointerId: number;
  source: DraggedTile;
  start: PointerPosition;
  isActive: boolean;
}>;

type DragPreviewState = Readonly<{
  source: DraggedTile;
  position: PointerPosition;
}>;

type OnlineInputTrace = Readonly<{
  lastUiAction: string;
  lastHandler: string;
  lastCommand: string;
  lastError: string;
}>;

type OnlineBotTimingContext = Readonly<{
  gameId: string;
  botName: string;
  difficulty: string;
  turnKey: string;
  timerStartedAt: number;
  timerDurationMs: number;
  deadlineAt: number;
}>;

const RACK_LAYOUT_STORAGE_PREFIX = 'okey-online-rack-layout:';
const ONLINE_TURN_TIMER_RETRY_DELAY_MS = 250;

export function OnlineGameClient({ gameId }: { gameId: string }) {
  const router = useRouter();
  const [identity, setIdentity] = useState<OnlineClientIdentity | null>(null);
  const [game, setGame] = useState<PlayerGameViewResponse | null>(null);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [rackLayout, setRackLayout] = useState<RackLayout>({ rows: [[], []], groupBoundaries: [[], []] });
  const [invalidTileIds, setInvalidTileIds] = useState<readonly string[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [processingTurnTimerCommandKey, setProcessingTurnTimerCommandKey] = useState<string | null>(null);
  const [dismissedWinGameId, setDismissedWinGameId] = useState<string | null>(null);
  const [dragTarget, setDragTarget] = useState<TableDropTarget>({ type: 'none' });
  const [dragPreview, setDragPreview] = useState<DragPreviewState | null>(null);
  const [mobileLandscapeMode, setMobileLandscapeMode] = useState(false);
  const [onlineInputDebugEnabled, setOnlineInputDebugEnabled] = useState(false);
  const [onlineInputTrace, setOnlineInputTrace] = useState<OnlineInputTrace>({ lastUiAction: '-', lastHandler: '-', lastCommand: '-', lastError: '-' });
  const dragSession = useRef<DragSession | null>(null);
  const gameRootRef = useRef<HTMLElement | null>(null);
  const rackGeometryRef = useRef<RackRowGeometry[] | null>(null);
  const deferredGameRef = useRef<PlayerGameViewResponse | null>(null);
  const latestGameRef = useRef<PlayerGameViewResponse | null>(null);
  const commandInFlightRef = useRef(false);
  const suppressClickRef = useRef(false);
  const turnTimerCommandRef = useRef<string | null>(null);
  const prepareBotTurnRef = useRef<string | null>(null);
  const turnTimerRetryTimeoutRef = useRef<number | null>(null);
  const nowMs = useNowMs(250);
  const mobileDebug = useMobileDebug();
  const { markMounted } = mobileDebug;

  useEffect(() => {
    markMounted('onlineGame', 'OnlineGame mounted: yes');
  }, [markMounted]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setOnlineInputDebugEnabled(process.env.NODE_ENV !== 'production' && new URLSearchParams(window.location.search).get('debugOnlineInput') === '1');
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, []);

  const applyGameView = useCallback((nextGame: PlayerGameViewResponse) => {
    latestGameRef.current = nextGame;
    setGame(nextGame);
    const selfPlayer = nextGame.players.find((player) => player.id === nextGame.selfPlayerId);

    if (selfPlayer && hasHand(selfPlayer)) {
      setRackLayout((current) => {
        const previousLayout = getRackTileIds(current).length > 0 ? current : readStoredRackLayout(gameId, nextGame.selfPlayerId);
        const nextLayout = createRackLayout(selfPlayer.hand, previousLayout);
        writeStoredRackLayout(gameId, nextGame.selfPlayerId, nextLayout);

        return nextLayout;
      });
    }
  }, [gameId]);

  const loadGame = useCallback(async (): Promise<PlayerGameViewResponse | null> => {
    const stored = await readOnlineIdentity();
    setIdentity(stored);

    if (!stored) {
      setMessage('Bitte erst auf der Online-Seite einen Namen waehlen.');
      return null;
    }

    const response = await fetch('/api/online/games/' + gameId, {
      headers: onlineAuthHeaders(stored),
      cache: 'no-store',
    });
    const data = await readApiResponse<{ game: PlayerGameViewResponse }>(response);

    if (shouldDeferOnlineRefetchDuringDrag(Boolean(dragSession.current?.isActive))) {
      deferredGameRef.current = data.game;
      return data.game;
    }

    applyGameView(data.game);
    return data.game;
  }, [applyGameView, gameId]);
  const realtime = useOnlineRealtime({
    gameId,
    currentVersion: game?.version ?? null,
    onRefetch: async () => {
      await loadGame();
    },
  });

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadGame().catch((error) => setMessage(formatOnlineErrorMessage(error, 'gameLoad')));
    }, 0);
    const intervalId = window.setInterval(() => {
      void loadGame().catch(() => undefined);
    }, realtime.pollingIntervalMs);

    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
    };
  }, [loadGame, realtime.pollingIntervalMs]);

  useEffect(() => () => {
    if (turnTimerRetryTimeoutRef.current !== null) {
      window.clearTimeout(turnTimerRetryTimeoutRef.current);
    }
  }, []);

  const self = useMemo((): PrivatePlayerView | null => {
    const player = game?.players.find((candidate) => candidate.id === game.selfPlayerId);

    return player && hasHand(player) ? player : null;
  }, [game]);
  const selectedTile = self?.hand.find((tile) => tile.id === selectedTileId) ?? null;
  const isOwnTurn = Boolean(game && game.activePlayerId === game.selfPlayerId && game.status === 'active');
  const canDraw = isOwnTurn && game?.phase === 'waitingForDraw';
  const canTakeDiscard = Boolean(canDraw && game?.takeableDiscard.canTake && game.takeableDiscard.topTile);
  const canDiscard = Boolean(isOwnTurn && game?.phase === 'waitingForDiscard' && selectedTile);
  const canDropRackTile = Boolean(isOwnTurn && game?.phase === 'waitingForDiscard');
  const tableState = useMemo(() => (game ? createOnlineTableState(game) : null), [game]);
  const tableHuman = tableState?.players.find((player) => player.id === game?.selfPlayerId) ?? null;
  const turnTimer = game?.turnTimer ?? null;
  const activeTurnPlayer = game?.players.find((player) => player.id === game.activePlayerId) ?? null;
  const viewerIsHost = Boolean(game?.players.find((player) => player.id === game.selfPlayerId)?.isHost);
  const turnTimerRemainingMs = turnTimer ? Math.max(0, turnTimer.deadlineAt - nowMs) : 0;
  const botThinkingPlayerId = turnTimer?.kind === 'bot' ? turnTimer.activePlayerId : null;
  const botTurnTimerCommandSnapshot: OnlineTurnTimerCommandSnapshot | null = turnTimer?.kind === 'bot' && game
    ? { type: 'botTurn', expectedVersion: game.version, activePlayerId: turnTimer.activePlayerId, turnKey: turnTimer.turnKey }
    : null;
  const botThinkingProcessing = Boolean(
    botTurnTimerCommandSnapshot &&
      processingTurnTimerCommandKey === createOnlineTurnTimerCommandKey(botTurnTimerCommandSnapshot) &&
      turnTimerRemainingMs <= 0,
  );
  const humanTimerPlayerId = turnTimer?.kind === 'human' ? turnTimer.activePlayerId : null;
  const isFinished = game?.status === 'finished';
  const showWinDialog = Boolean(game?.status === 'finished' && dismissedWinGameId !== game.gameId);

  async function sendCommand(type: CommandType, tileId?: string) {
    if (!identity || !game || commandInFlightRef.current) {
      recordOnlineInput({ lastCommand: 'blocked ' + type, lastError: 'identity=' + Boolean(identity) + ' game=' + Boolean(game) + ' inFlight=' + commandInFlightRef.current });
      return;
    }

    if ((type === 'discardTile' || type === 'discardAndDeclareWin') && !hasRequiredOnlineCommandTileId(type, tileId)) {
      setMessage(type === 'discardAndDeclareWin' ? 'Gewinn nicht moeglich: Der gezogene Stein konnte nicht bestimmt werden.' : 'Dieser Stein kann nicht abgelegt werden.');
      return;
    }

    const commandTileId = tileId?.trim();

    commandInFlightRef.current = true;
    setBusy(true);
    setMessage('');
    recordOnlineInput({ lastCommand: type + ' expectedVersion=' + game.version, lastError: '-' });

    try {
      const response = await fetch('/api/online/games/' + gameId + '/commands', {
        method: 'POST',
        headers: onlineAuthHeaders(identity),
        body: JSON.stringify({
          commandId: createOnlineCommandId(),
          type,
          expectedVersion: game.version,
          tileId: commandTileId,
          visibleArrangement: type === 'discardAndDeclareWin' && commandTileId ? removeTileFromRack(rackLayout, commandTileId) : undefined,
        }),
      });
      const data = await readApiResponse<{ game: PlayerGameViewResponse }>(response);
      deferredGameRef.current = null;
      applyGameView(data.game);
      setSelectedTileId(null);
      setInvalidTileIds([]);
    } catch (error) {
      const formattedMessage = formatOnlineErrorMessage(error, 'gameAction');
      setMessage(formattedMessage);
      recordOnlineInput({ lastError: formattedMessage });
      if (type === 'discardAndDeclareWin' && commandTileId) {
        setInvalidTileIds(getRackTileIds(removeTileFromRack(rackLayout, commandTileId)));
      }
    } finally {
      commandInFlightRef.current = false;
      setBusy(false);
    }
  }

  async function sendTurnTimerCommand(
    type: 'botTurn' | 'timeoutTurn',
    expectedVersion: number,
    activePlayerId: string,
    turnKey: string,
    botTiming: OnlineBotTimingContext | null = null,
  ) {
    if (!identity || !game || commandInFlightRef.current) {
      return;
    }

    const commandId = createOnlineCommandId();
    const commandSnapshot: OnlineTurnTimerCommandSnapshot = { type, expectedVersion, activePlayerId, turnKey };
    const processingCommandKey = type === 'botTurn' ? createOnlineTurnTimerCommandKey(commandSnapshot) : null;

    try {
      if (processingCommandKey) {
        setProcessingTurnTimerCommandKey(processingCommandKey);
      }

      const shouldLogBotTiming = botTiming !== null && process.env.NODE_ENV === 'development';
      const botTurnCommandSentAt = shouldLogBotTiming ? Date.now() : null;

      if (botTiming && botTurnCommandSentAt !== null) {
        console.info('BOT_COMMAND_SEND', {
          ...botTiming,
          commandId,
          clientPlayerId: game.selfPlayerId,
          botTurnCommandSentAt,
          sentAt: botTurnCommandSentAt,
          commandAfterDeadlineMs: botTurnCommandSentAt - botTiming.deadlineAt,
        });
      }

      const response = await fetch('/api/online/games/' + gameId + '/turn-timer', {
        method: 'POST',
        headers: onlineAuthHeaders(identity),
        body: JSON.stringify({
          commandId,
          type,
          expectedVersion,
          activePlayerId,
          turnKey,
        }),
      });
      const data = await readApiResponse<{ game: PlayerGameViewResponse }>(response);
      const clientReceivedUpdateAt = shouldLogBotTiming ? Date.now() : null;
      deferredGameRef.current = null;
      applyGameView(data.game);
      setProcessingTurnTimerCommandKey(null);
      setSelectedTileId(null);
      setInvalidTileIds([]);

      if (botTiming && botTurnCommandSentAt !== null && clientReceivedUpdateAt !== null) {
        console.info('BOT_COMMAND_SUCCESS', {
          ...botTiming,
          commandId,
          clientPlayerId: game.selfPlayerId,
          responseStatus: response.status,
          clientReceivedUpdateAt,
          requestRoundTripMs: clientReceivedUpdateAt - botTurnCommandSentAt,
          totalAfterDeadlineMs: clientReceivedUpdateAt - botTiming.deadlineAt,
        });
      }
    } catch (error) {
      const messageText = error instanceof Error ? error.message : '';
      const failureAction = classifyOnlineTurnTimerFailure(error);
      const failureReceivedAt = Date.now();

      if (botTiming && process.env.NODE_ENV === 'development') {
        console.info('BOT_COMMAND_FAILED', {
          ...botTiming,
          commandId,
          clientPlayerId: game?.selfPlayerId ?? null,
          responseErrorMessage: messageText || String(error),
          willRefetch: true,
        });
      }

      if (failureAction === 'report' && messageText) {
        setMessage(formatOnlineErrorMessage(error, 'gameAction'));
        setProcessingTurnTimerCommandKey(null);
      } else if (failureAction !== 'report') {
        setMessage('');
      }

      void loadGame()
        .then((latestGame) => {
          if (botTiming && process.env.NODE_ENV === 'development') {
            console.info('[online-bot-command] refetch-success', { ...botTiming, commandId, clientPlayerId: game?.selfPlayerId ?? null });
          }

          if (failureAction !== 'retry' || !latestGame || !isOnlineTurnTimerCommandCurrent(latestGame, commandSnapshot)) {
            if (processingCommandKey) {
              setProcessingTurnTimerCommandKey(null);
            }
            return;
          }

          if (turnTimerRetryTimeoutRef.current !== null) {
            window.clearTimeout(turnTimerRetryTimeoutRef.current);
          }

          const retryDelayMs = getOnlineTurnTimerRetryDelayMs(error, Date.now() - failureReceivedAt, ONLINE_TURN_TIMER_RETRY_DELAY_MS);

          turnTimerRetryTimeoutRef.current = window.setTimeout(() => {
            turnTimerRetryTimeoutRef.current = null;
            const currentGame = latestGameRef.current;

            if (!currentGame || !isOnlineTurnTimerCommandCurrent(currentGame, commandSnapshot)) {
              return;
            }

            void sendTurnTimerCommand(type, expectedVersion, activePlayerId, turnKey, botTiming);
          }, retryDelayMs);
        })
        .catch((refetchError) => {
          if (botTiming && process.env.NODE_ENV === 'development') {
            console.info('[online-bot-command] refetch-error', {
              ...botTiming,
              commandId,
              clientPlayerId: game?.selfPlayerId ?? null,
              message: refetchError instanceof Error ? refetchError.message : String(refetchError),
            });
          }
        });
    }
  }

  useEffect(() => {
    if (!processingTurnTimerCommandKey || !game || !turnTimer) {
      return;
    }

    const currentCommandSnapshot: OnlineTurnTimerCommandSnapshot = {
      type: turnTimer.kind === 'bot' ? 'botTurn' : 'timeoutTurn',
      expectedVersion: game.version,
      activePlayerId: turnTimer.activePlayerId,
      turnKey: turnTimer.turnKey,
    };

    if (processingTurnTimerCommandKey !== createOnlineTurnTimerCommandKey(currentCommandSnapshot)) {
      setProcessingTurnTimerCommandKey(null);
    }
  }, [game, processingTurnTimerCommandKey, turnTimer]);

  async function prepareBotTurn(expectedVersion: number, activePlayerId: string, turnKey: string) {
    if (!identity || !game) {
      return;
    }

    try {
      await fetch('/api/online/games/' + gameId + '/prepare-bot-turn', {
        method: 'POST',
        headers: onlineAuthHeaders(identity),
        body: JSON.stringify({
          commandId: createOnlineCommandId(),
          type: 'botTurn',
          expectedVersion,
          activePlayerId,
          turnKey,
        }),
      });
    } catch (error) {
      if (process.env.NODE_ENV === 'development') {
        console.info('[online-bot-timing] prepare-request-failed', { message: error instanceof Error ? error.message : String(error) });
      }
    }
  }

  useEffect(() => {
    if (!game || !turnTimer || game.status === 'finished') {
      turnTimerCommandRef.current = null;
      return;
    }

    if (!activeTurnPlayer) {
      return;
    }

    const expectedVersion = game.version;
    const commandType = turnTimer.kind === 'bot' ? 'botTurn' : 'timeoutTurn';
    const timerKey = commandType + ':' + turnTimer.turnKey + ':' + expectedVersion;
    const viewerMaySendTimerCommand = canViewerSendOnlineTurnTimerCommand(game, commandType);

    if (viewerMaySendTimerCommand && turnTimerCommandRef.current === timerKey) {
      return;
    }

    const botTiming: OnlineBotTimingContext | null =
      turnTimer.kind === 'bot'
        ? {
            botName: activeTurnPlayer.name,
            gameId,
            difficulty: activeTurnPlayer.botDifficulty ?? 'medium',
            turnKey: turnTimer.turnKey,
            timerStartedAt: turnTimer.startedAt,
            timerDurationMs: turnTimer.durationMs,
            deadlineAt: turnTimer.deadlineAt,
          }
        : null;

    if (botTiming && process.env.NODE_ENV === 'development') {
      console.info('BOT_TIMER_START', {
        ...botTiming,
        clientPlayerId: game.selfPlayerId,
        viewerMaySendTimerCommand,
      });
    }

    if (!viewerMaySendTimerCommand) {
      return;
    }

    turnTimerCommandRef.current = timerKey;

    if (botTiming) {
      const prepareKey = 'prepare:' + timerKey;

      if (prepareBotTurnRef.current !== prepareKey) {
        prepareBotTurnRef.current = prepareKey;
        void prepareBotTurn(expectedVersion, turnTimer.activePlayerId, turnTimer.turnKey);
      }
    }

    const timeoutId = window.setTimeout(() => {
      if (botTiming && process.env.NODE_ENV === 'development') {
        console.info('BOT_TIMER_DONE', {
          ...botTiming,
          clientPlayerId: game.selfPlayerId,
          commandAfterDeadlineMs: Date.now() - botTiming.deadlineAt,
        });
      }

      void sendTurnTimerCommand(commandType, expectedVersion, turnTimer.activePlayerId, turnTimer.turnKey, botTiming);
    }, Math.max(0, turnTimer.deadlineAt - Date.now()));

    return () => {
      window.clearTimeout(timeoutId);
    };
  // Timer scheduling intentionally keys off server-provided turn metadata and game version.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.gameId, game?.version, turnTimer?.turnKey, turnTimer?.deadlineAt, turnTimer?.kind, activeTurnPlayer?.id, viewerIsHost, identity?.mode]);

  function runClickAlternative(action: () => void) {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }

    action();
  }

  function reportTileTouchStart(event: React.TouchEvent<HTMLElement>) {
    const target = event.target as HTMLElement;

    if (target.closest('[data-testid="tile-button"]')) {
      mobileDebug.record('Tile touchstart reached');
    }
  }

  function drawFromPileAction() {
    recordOnlineInput({ lastUiAction: 'draw', lastHandler: 'drawFromPileAction' });
    void sendCommand('drawFromPile');
  }

  function takePreviousDiscardAction() {
    recordOnlineInput({ lastUiAction: 'take', lastHandler: 'takePreviousDiscardAction' });
    void sendCommand('takePreviousDiscard');
  }

  function discardTileAction(tileId: string) {
    recordOnlineInput({ lastUiAction: 'discard ' + tileId, lastHandler: 'discardTileAction' });
    void sendCommand('discardTile', tileId);
  }

  function recordOnlineInput(update: Partial<OnlineInputTrace>) {
    if (process.env.NODE_ENV !== 'production') {
      console.info('[online-input]', update);
    }

    if (onlineInputDebugEnabled) {
      setOnlineInputTrace((current) => ({ ...current, ...update }));
    }
  }

  function runMobileDrawTap() {
    if (!canDraw || busy || commandInFlightRef.current) {
      recordOnlineInput({ lastUiAction: 'draw blocked', lastError: 'canDraw=' + canDraw + ' busy=' + busy + ' inFlight=' + commandInFlightRef.current });
      return;
    }

    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 350);
    drawFromPileAction();
  }

  function runMobileTakeDiscardTap() {
    if (!canTakeDiscard || busy || commandInFlightRef.current) {
      recordOnlineInput({ lastUiAction: 'take blocked', lastError: 'canTake=' + canTakeDiscard + ' busy=' + busy + ' inFlight=' + commandInFlightRef.current });
      return;
    }

    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 350);
    takePreviousDiscardAction();
  }

  function discardSelectedAction() {
    if (selectedTile) {
      discardTileAction(selectedTile.id);
    }
  }

  function declareVisibleWinAction(tileId: string) {
    void sendCommand('discardAndDeclareWin', tileId);
  }

  function declareSelectedWinAction() {
    if (selectedTile) {
      declareVisibleWinAction(selectedTile.id);
    }
  }

  function startDrawPileDrag(event: React.PointerEvent<HTMLButtonElement>) {
    if (!canDraw || busy || commandInFlightRef.current) {
      return;
    }

    mobileDebug.record('Online: Ziehstapel Pointerdown erkannt');
    startTableDrag(event, {
      sourceType: 'drawPile',
      tileId: null,
      tile: null,
      originRackPosition: null,
      isFaceDown: true,
    });
  }

  function startPreviousDiscardDrag(event: React.PointerEvent<HTMLButtonElement>, tile: Tile) {
    if (!canTakeDiscard || busy || commandInFlightRef.current || tile.id !== game?.takeableDiscard.topTile?.id) {
      return;
    }

    mobileDebug.record('Online: Ablagestein Pointerdown erkannt');
    startTableDrag(event, {
      sourceType: 'previousDiscard',
      tileId: tile.id,
      tile,
      originRackPosition: null,
      isFaceDown: false,
    });
  }

  function startRackTileDrag(event: React.PointerEvent<HTMLButtonElement>, tile: Tile, position: RackPosition) {
    if (busy || commandInFlightRef.current || game?.status === 'finished') {
      return;
    }

    mobileDebug.record('Online: Rack-Stein Pointerdown erkannt');
    startTableDrag(event, {
      sourceType: 'rackTile',
      tileId: tile.id,
      tile,
      originRackPosition: position,
      isFaceDown: false,
    });
  }

  function startTableDrag(event: React.PointerEvent<HTMLButtonElement>, source: DraggedTile) {
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Some browsers may reject pointer capture after touch cancellation; window listeners still handle the drag.
    }

    dragSession.current = {
      pointerId: event.pointerId,
      source,
      start: { x: event.clientX, y: event.clientY },
      isActive: false,
    };
    mobileDebug.record('Online: Drag-Start ' + source.sourceType);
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
      setDragPreview({ source: session.source, position: current });
      suppressClickRef.current = true;
      mobileDebug.record('Online: Drag-Schwelle erreicht');
    }

    event.preventDefault();
    if (scrollWindowForDrag(current)) {
      rackGeometryRef.current = getRackRowGeometries();
    }
    setDragPreview({ source: session.source, position: current });
    updateDropTarget(getDropTargetFromPoint(current));
  }

  function handlePointerUp(event: PointerEvent) {
    const session = dragSession.current;

    if (!session || session.pointerId !== event.pointerId) {
      return;
    }

    cleanupPointerListeners();
    dragSession.current = null;
    setTileDragging(false, document.body, gameRootRef.current);

    if (!session.isActive) {
      const mobileTapCommand = resolveOnlineMobileSourceTapCommand(session.source, mobileLandscapeMode);

      rackGeometryRef.current = null;
      setDragPreview(null);
      setDragTarget({ type: 'none' });

      if (mobileTapCommand === 'drawFromPile') {
        runMobileDrawTap();
        return;
      }

      if (mobileTapCommand === 'takePreviousDiscard') {
        runMobileTakeDiscardTap();
        return;
      }

      flushDeferredGame();
      return;
    }

    event.preventDefault();
    suppressClickRef.current = shouldSuppressClickAfterOnlineDrag(true);
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 350);

    const target = getDropTargetFromPoint({ x: event.clientX, y: event.clientY });
    mobileDebug.record('Online: Drop-Ziel ' + target.type);
    rackGeometryRef.current = null;
    setDragPreview(null);
    setDragTarget({ type: 'none' });

    if (session.source.sourceType === 'rackTile') {
      const rackTileAction = resolveOnlineRackTileDragAction(session.source, target);

      if (!rackTileAction) {
        setMessage('Dieser Stein kann nicht bewegt werden.');
        flushDeferredGame();
        return;
      }

      if (rackTileAction.command === 'reorderRack' && target.type === 'rack') {
        setRackLayout((current) => {
          const nextLayout = moveTileInRack(current, rackTileAction.tileId, target.position);

          if (game) {
            writeStoredRackLayout(gameId, game.selfPlayerId, nextLayout);
          }

          return nextLayout;
        });
        flushDeferredGame();
        return;
      }

      if (!canDropRackTile) {
        setMessage('Du kannst deine Steine sortieren, aber erst in der Ablegephase ablegen.');
        flushDeferredGame();
        return;
      }

      if (rackTileAction.command === 'discardTile') {
        discardTileAction(rackTileAction.tileId);
        return;
      }

      if (rackTileAction.command === 'discardAndDeclareWin') {
        declareVisibleWinAction(rackTileAction.tileId);
        return;
      }

      setMessage('Lege den Stein auf ein gültiges Ziel.');
      flushDeferredGame();
      return;
    }

    const dragCommand = resolveOnlineDragCommand(session.source, target, game?.takeableDiscard.topTile?.id ?? null);

    if (!dragCommand) {
      setMessage('Lege den Stein auf deinem Brett ab.');
      flushDeferredGame();
      return;
    }

    if (dragCommand === 'drawFromPile') {
      drawFromPileAction();
      return;
    }

    if (dragCommand === 'takePreviousDiscard') {
      takePreviousDiscardAction();
      return;
    }
  }

  function handlePointerCancel() {
    cleanupPointerListeners();
    dragSession.current = null;
    setTileDragging(false, document.body, gameRootRef.current);
    rackGeometryRef.current = null;
    setDragPreview(null);
    setDragTarget({ type: 'none' });
    flushDeferredGame();
  }

  function cleanupPointerListeners() {
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerup', handlePointerUp);
    window.removeEventListener('pointercancel', handlePointerCancel);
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

    const nearbyRackPosition = findNearestRackPosition(position, rackGeometryRef.current ?? getRackRowGeometries());

    if (nearbyRackPosition) {
      return {
        type: 'rack',
        position: nearbyRackPosition,
      };
    }

    return { type: 'none' };
  }

  function flushDeferredGame() {
    const deferredGame = deferredGameRef.current;

    if (!deferredGame) {
      return;
    }

    deferredGameRef.current = null;
    applyGameView(deferredGame);
  }

  useEffect(() => {
    const gameRoot = gameRootRef.current;

    return () => {
      cleanupPointerListeners();
      setTileDragging(false, document.body, gameRoot);
    };
  // Pointer cleanup must run on unmount for whichever drag handler instance registered listeners.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="okey-page">
      <section ref={gameRootRef} className="okey-page-shell okey-game-screen" onTouchStartCapture={reportTileTouchStart}>
        <MobileGameModePrompt gameRootRef={gameRootRef} onModeChange={setMobileLandscapeMode} />
        <div className="okey-game-topbar">
          <div className="flex min-w-0 items-center gap-2">
            <Link className="okey-button-ghost inline-flex min-h-9 items-center justify-center px-3 py-1.5 text-xs" href={game?.roomCode ? '/online/room/' + game.roomCode + '?view=lobby' : '/online'}>
              Zum Raum
            </Link>
            <Link className="okey-button-secondary inline-flex min-h-9 items-center justify-center px-3 py-1.5 text-xs" href="/">
              Startseite
            </Link>
          </div>
          <div className="okey-card okey-online-status rounded-2xl p-3">
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <div className="min-w-0">
                <p className="okey-eyebrow">Online-Spiel</p>
                <h1 className="truncate text-xl font-black tracking-tight text-[#23180f]">{game?.roomCode ?? gameId}</h1>
              </div>
              <p className="rounded-full bg-[#fffaf0] px-3 py-1 text-[10px] font-black uppercase tracking-[0.12em] text-[#72573d]" aria-live="polite">
                Verbindung: {realtime.status}
              </p>
              {game?.players.map((player) => (
                <span
                  key={player.id}
                  className={[
                    'rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wide',
                    player.id === game.activePlayerId ? 'bg-[#20b9a7] text-[#04382f]' : 'bg-[#fffaf0] text-[#72573d]',
                    player.connected ? '' : 'outline outline-1 outline-[#b9312d]/35',
                  ].join(' ')}
                >
                  {player.name} · {player.handCount}
                </span>
              ))}
            </div>
          </div>
        </div>
        {isFinished ? (
          <div className="okey-card mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3">
            <div>
              <p className="text-sm font-black text-[#23180f]">
                {game?.result ? 'Spiel beendet. ' + (game.players.find((player) => player.id === game.result?.winnerId)?.name ?? game.result.winnerId) + ' hat gewonnen.' : 'Spiel beendet.'}
              </p>
              <OnlineGameRewardNotice amount={game?.winRewardCoins} />
            </div>
            <Link className="okey-button-secondary px-3 py-2 text-sm" href={game?.roomCode ? '/online/room/' + game.roomCode + '?view=lobby' : '/online'}>
              Zum Raum
            </Link>
          </div>
        ) : null}
        <div className="okey-game-table-wrap">
          {tableState && tableHuman && self ? (
            <GameTable
              state={tableState}
              humanPlayer={tableHuman}
              sortedHumanTiles={self.hand}
              selectedTileId={selectedTileId}
              botThinkingPlayerId={botThinkingPlayerId}
              botThinkingDurationMs={turnTimer?.kind === 'bot' ? turnTimer.durationMs : undefined}
              botThinkingProcessing={botThinkingProcessing}
              humanTimerPlayerId={humanTimerPlayerId}
              humanTimerDurationMs={turnTimer?.kind === 'human' ? turnTimer.durationMs : undefined}
              humanTimerRemainingMs={turnTimerRemainingMs}
              canDraw={!busy && canDraw}
              canTakeDiscard={!busy && canTakeDiscard}
              canDropRackTile={!busy && canDropRackTile}
              previousPlayerId={game?.takeableDiscard.playerId ?? ''}
              onDraw={() => runClickAlternative(drawFromPileAction)}
              onTakeDiscard={() => runClickAlternative(takePreviousDiscardAction)}
              onStartDrawDrag={startDrawPileDrag}
              onStartDiscardDrag={startPreviousDiscardDrag}
              activeDropTarget={dragTarget}
              mobileLandscapeMode={mobileLandscapeMode}
              playerShopSelections={Object.fromEntries(
                (game?.players ?? []).map((player) => [player.id, player.publicShopSelection ?? null]),
              )}
              humanRack={
                <TileRack
                  tiles={self.hand}
                  selectedTileId={selectedTileId}
                  disabled={busy || game?.status === 'finished'}
                  invalidTileIds={invalidTileIds}
                  layout={rackLayout}
                  activeDropPosition={dragTarget.type === 'rack' ? dragTarget.position : null}
                  onSelect={(tileId) => {
                    setSelectedTileId((current) => (current === tileId ? null : tileId));
                    setInvalidTileIds([]);
                  }}
                  onLayoutChange={(layout) => {
                    setRackLayout(layout);
                    if (game) {
                      writeStoredRackLayout(gameId, game.selfPlayerId, layout);
                    }
                    setInvalidTileIds([]);
                  }}
                  onStartTileDrag={startRackTileDrag}
                />
              }
            />
          ) : (
            <div className="okey-card rounded-2xl p-3">
              <p className="px-1 text-sm font-black text-[#23180f]">Spielstand wird geladen.</p>
            </div>
          )}
        </div>
        <div className="okey-game-actionbar">
          <details className="okey-card okey-controls-card rounded-[1rem] p-2">
            <summary className="cursor-pointer select-none text-xs font-black uppercase tracking-[0.12em] text-[#72573d]">
              Fallback-Aktionen
            </summary>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="okey-eyebrow">Aktionen</p>
                <p className="text-xs font-semibold text-[#72573d]">Version {game?.version ?? '-'} · {game?.phase ?? 'laden'}</p>
              </div>
            </div>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
              <button
                className="okey-button w-full px-2.5 py-1.5 text-[11px] sm:text-xs"
                disabled={!canDiscard}
                onClick={discardSelectedAction}
              >
                Ausgewaehlten Stein ablegen
              </button>
              <button
                className="okey-button-secondary w-full px-2.5 py-1.5 text-[11px] sm:text-xs"
                disabled={!canDiscard}
                onClick={declareSelectedWinAction}
              >
                Ablegen und Okey melden
              </button>
            </div>
          </details>
          <p className={['okey-toast rounded-2xl border border-[#d9a04d]/45 bg-[#fff3cf] px-4 py-3 text-sm font-semibold text-[#563313] shadow-xl', busy || message ? '' : 'hidden'].join(' ')} aria-live="polite">
            {busy ? 'Zug wird gesendet ...' : message}
          </p>
        </div>
        {onlineInputDebugEnabled ? (
          <aside data-testid="online-input-debug" className="mx-3 mt-3 rounded border border-amber-500/60 bg-amber-100 p-3 font-mono text-xs text-[#563313]">
            <div>game={gameId} self={game?.selfPlayerId ?? '-'} active={game?.activePlayerId ?? '-'}</div>
            <div>ownTurn={isOwnTurn ? 'true' : 'false'} phase={game?.phase ?? '-'} status={game?.status ?? '-'} version={game?.version ?? '-'}</div>
            <div>selected={selectedTileId ?? '-'} draw={canDraw ? 'true' : 'false'} take={canTakeDiscard ? 'true' : 'false'} discard={canDiscard ? 'true' : 'false'} inFlight={commandInFlightRef.current ? 'true' : 'false'}</div>
            <div>handlers: draw=true take=true discard=true</div>
            <div>ui={onlineInputTrace.lastUiAction} handler={onlineInputTrace.lastHandler}</div>
            <div>command={onlineInputTrace.lastCommand} error={onlineInputTrace.lastError}</div>
          </aside>
        ) : null}
        {dragPreview ? <OnlineDragPreview preview={dragPreview} /> : null}
        {game?.status === 'finished' && showWinDialog ? (
          <WinDialog
            result={game.result}
            finishReason={game.result ? 'declaredWin' : 'drawPileEmpty'}
            rewardCoins={game.winRewardCoins}
            players={game.players.map(toTablePlayer)}
            onClose={() => setDismissedWinGameId(game.gameId)}
            onNewGame={() => router.push('/online/room/' + game.roomCode + '?view=lobby')}
            newGameLabel="Zum Raum"
          />
        ) : null}
      </section>
    </main>
  );
}

function hasHand(player: PlayerGameView): player is PrivatePlayerView {
  return 'hand' in player;
}

export function createOnlineTableState(game: PlayerGameViewResponse): GameState {
  return {
    phase: game.phase,
    status: game.status,
    players: game.players.map(toTablePlayer),
    drawPile: createHiddenTiles('draw-pile', game.drawPileCount),
    discardPiles: Object.fromEntries(game.discardPiles.map((pile) => [pile.playerId, pile.topTile ? [pile.topTile] : []])),
    indicatorTile: game.indicatorTile,
    okeyTile: game.okeyTile,
    activePlayerId: game.activePlayerId,
    startingPlayerId: game.players[0]?.id ?? game.activePlayerId,
    turnNumber: game.turnNumber,
    revision: game.version,
    finishReason: game.result ? 'declaredWin' : null,
    result: game.result,
    lastAction: game.lastAction,
  };
}

function toTablePlayer(player: PlayerGameView): Player {
  const hand = hasHand(player) ? player.hand : createHiddenTiles('hidden-hand-' + player.id, player.handCount);

  if (player.memberType === 'bot') {
    return {
      id: player.id,
      name: player.name,
      seatIndex: player.seatIndex,
      playerType: 'bot',
      isBot: true,
      botDifficulty: player.botDifficulty ?? 'medium',
      hand,
    };
  }

  return {
    id: player.id,
    name: player.name,
    seatIndex: player.seatIndex,
    playerType: 'human',
    isBot: false,
    hand,
  };
}

function createHiddenTiles(prefix: string, count: number): readonly Tile[] {
  return Array.from({ length: count }, (_, index): Tile => ({
    id: prefix + '-' + index,
    kind: 'number',
    color: 'black',
    number: 1,
    copy: 1,
  }));
}

function readStoredRackLayout(gameId: string, selfPlayerId: string): RackLayout | undefined {
  try {
    const rawValue = window.sessionStorage.getItem(getRackLayoutStorageKey(gameId, selfPlayerId));

    if (!rawValue) {
      return undefined;
    }

    const parsed = JSON.parse(rawValue) as RackLayout;

    if (!Array.isArray(parsed.rows) || parsed.rows.length !== 2) {
      return undefined;
    }

    return normalizeRackLayout(parsed);
  } catch {
    return undefined;
  }
}

function writeStoredRackLayout(gameId: string, selfPlayerId: string, layout: RackLayout): void {
  try {
    window.sessionStorage.setItem(getRackLayoutStorageKey(gameId, selfPlayerId), JSON.stringify(normalizeRackLayout(layout)));
  } catch {
    // Session storage is only a convenience for reloads; gameplay must not depend on it.
  }
}

function getRackLayoutStorageKey(gameId: string, selfPlayerId: string): string {
  return RACK_LAYOUT_STORAGE_PREFIX + gameId + ':' + selfPlayerId;
}

function scrollWindowForDrag(position: PointerPosition): boolean {
  if (document.body.classList.contains('is-mobile-game-mode')) {
    return false;
  }

  const edgeSize = 96;
  const maxStep = 180;
  const rackRow = document.querySelector<HTMLElement>('[data-rack-row]');

  if (position.y > window.innerHeight - edgeSize) {
    const rackRect = rackRow?.getBoundingClientRect();
    const step = rackRect && rackRect.top > position.y - rackRect.height / 2
      ? Math.min(maxStep, Math.max(24, rackRect.top - position.y + rackRect.height / 2))
      : 24;

    window.scrollBy({ top: step, behavior: 'auto' });
    return true;
  }

  if (position.y < edgeSize) {
    const rackRect = rackRow?.getBoundingClientRect();
    const step = rackRect && rackRect.bottom < position.y + rackRect.height / 2
      ? Math.min(maxStep, Math.max(24, position.y - rackRect.bottom + rackRect.height / 2))
      : 24;

    window.scrollBy({ top: -step, behavior: 'auto' });
    return true;
  }

  return false;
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

function useNowMs(intervalMs: number): number {
  const [now, setNow] = useState(0);

  useEffect(() => {
    const initialTimerId = window.setTimeout(() => setNow(Date.now()), 0);
    const intervalId = window.setInterval(() => setNow(Date.now()), intervalMs);

    return () => {
      window.clearTimeout(initialTimerId);
      window.clearInterval(intervalId);
    };
  }, [intervalMs]);

  return now;
}

function OnlineDragPreview({ preview }: Readonly<{ preview: DragPreviewState }>) {
  if (!preview.source.tile) {
    return null;
  }

  return (
    <div
      className="pointer-events-none fixed z-50 opacity-90 drop-shadow-2xl"
      style={{
        left: preview.position.x + 12,
        top: preview.position.y - 34,
      }}
      aria-hidden="true"
    >
      <TileView tile={preview.source.tile} />
    </div>
  );
}

async function readApiResponse<T = unknown>(response: Response): Promise<T> {
  const data = (await response.json()) as T & { error?: { code?: string; message?: string; retryAfterMs?: number } };

  if (!response.ok) {
    throw new OnlineApiResponseError(
      data.error?.code ?? null,
      data.error?.message ?? 'Die Anfrage ist fehlgeschlagen.',
      typeof data.error?.retryAfterMs === 'number' ? data.error.retryAfterMs : null,
    );
  }

  return data;
}
