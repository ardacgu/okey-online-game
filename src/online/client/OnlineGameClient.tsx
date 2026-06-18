'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRackLayout, moveTileInRack, removeTileFromRack, type RackLayout, type RackPosition } from '@/lib/rack-layout';
import { hasPassedDragThreshold, type DraggedTile, type PointerPosition, type TableDropTarget } from '@/lib/table-interaction';
import { GameTable } from '@/components/game/GameTable';
import { TileRack } from '@/components/game/TileRack';
import { TileView } from '@/components/game/TileView';
import type { GameState, Player, Tile } from '@/types/game';
import type { PlayerGameView, PlayerGameViewResponse, PrivatePlayerView } from '../domain/types';
import { onlineAuthHeaders, readOnlineIdentity, type OnlineClientIdentity } from './online-auth-client';
import { resolveOnlineDragCommand, resolveOnlineRackTileDragCommand, shouldDeferOnlineRefetchDuringDrag, shouldSuppressClickAfterOnlineDrag } from './online-table-drag';
import { useOnlineRealtime } from './useOnlineRealtime';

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

export function OnlineGameClient({ gameId }: { gameId: string }) {
  const [identity, setIdentity] = useState<OnlineClientIdentity | null>(null);
  const [game, setGame] = useState<PlayerGameViewResponse | null>(null);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [rackLayout, setRackLayout] = useState<RackLayout>({ rows: [[], []], groupBoundaries: [[], []] });
  const [invalidTileIds, setInvalidTileIds] = useState<readonly string[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragTarget, setDragTarget] = useState<TableDropTarget>({ type: 'none' });
  const [dragPreview, setDragPreview] = useState<DragPreviewState | null>(null);
  const dragSession = useRef<DragSession | null>(null);
  const deferredGameRef = useRef<PlayerGameViewResponse | null>(null);
  const commandInFlightRef = useRef(false);
  const suppressClickRef = useRef(false);

  const applyGameView = useCallback((nextGame: PlayerGameViewResponse) => {
    setGame(nextGame);
    const selfPlayer = nextGame.players.find((player) => player.id === nextGame.selfPlayerId);

    if (selfPlayer && hasHand(selfPlayer)) {
      setRackLayout((current) => createRackLayout(selfPlayer.hand, current));
    }
  }, []);

  const loadGame = useCallback(async () => {
    const stored = await readOnlineIdentity();
    setIdentity(stored);

    if (!stored) {
      setMessage('Bitte erst auf der Online-Seite einen Namen waehlen.');
      return;
    }

    const response = await fetch('/api/online/games/' + gameId, {
      headers: onlineAuthHeaders(stored),
      cache: 'no-store',
    });
    const data = await readApiResponse<{ game: PlayerGameViewResponse }>(response);

    if (shouldDeferOnlineRefetchDuringDrag(Boolean(dragSession.current?.isActive))) {
      deferredGameRef.current = data.game;
      return;
    }

    applyGameView(data.game);
  }, [applyGameView, gameId]);
  const realtime = useOnlineRealtime({
    gameId,
    currentVersion: game?.version ?? null,
    onRefetch: loadGame,
  });

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadGame().catch((error) => setMessage(error instanceof Error ? error.message : 'Spiel konnte nicht geladen werden.'));
    }, 0);
    const intervalId = window.setInterval(() => {
      void loadGame().catch(() => undefined);
    }, realtime.pollingIntervalMs);

    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
    };
  }, [loadGame, realtime.pollingIntervalMs]);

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

  async function sendCommand(type: CommandType, tileId?: string) {
    if (!identity || !game || commandInFlightRef.current) {
      return;
    }

    commandInFlightRef.current = true;
    setBusy(true);
    setMessage('');

    try {
      const response = await fetch('/api/online/games/' + gameId + '/commands', {
        method: 'POST',
        headers: onlineAuthHeaders(identity),
        body: JSON.stringify({
          commandId: crypto.randomUUID(),
          type,
          expectedVersion: game.version,
          tileId,
          visibleArrangement: type === 'discardAndDeclareWin' && tileId ? removeTileFromRack(rackLayout, tileId) : undefined,
        }),
      });
      const data = await readApiResponse<{ game: PlayerGameViewResponse }>(response);
      deferredGameRef.current = null;
      applyGameView(data.game);
      setSelectedTileId(null);
      setInvalidTileIds([]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Der Spielzug wurde abgelehnt.');
      if (type === 'discardAndDeclareWin' && tileId) {
        setInvalidTileIds(removeTileFromRack(rackLayout, tileId).rows.flat());
      }
    } finally {
      commandInFlightRef.current = false;
      setBusy(false);
    }
  }

  function runClickAlternative(action: () => void) {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }

    action();
  }

  function drawFromPileAction() {
    void sendCommand('drawFromPile');
  }

  function takePreviousDiscardAction() {
    void sendCommand('takePreviousDiscard');
  }

  function discardTileAction(tileId: string) {
    void sendCommand('discardTile', tileId);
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

    startTableDrag(event, {
      sourceType: 'previousDiscard',
      tileId: tile.id,
      tile,
      originRackPosition: null,
      isFaceDown: false,
    });
  }

  function startRackTileDrag(event: React.PointerEvent<HTMLButtonElement>, tile: Tile, position: RackPosition) {
    if (!canDropRackTile || busy || commandInFlightRef.current) {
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
      setDragPreview({ source: session.source, position: current });
      suppressClickRef.current = true;
    }

    event.preventDefault();
    scrollWindowForDrag(current);
    setDragPreview({ source: session.source, position: current });
    setDragTarget(getDropTargetFromPoint(current));
  }

  function handlePointerUp(event: PointerEvent) {
    const session = dragSession.current;

    if (!session || session.pointerId !== event.pointerId) {
      return;
    }

    cleanupPointerListeners();
    dragSession.current = null;
    setDragPreview(null);
    setDragTarget({ type: 'none' });

    if (!session.isActive) {
      flushDeferredGame();
      return;
    }

    event.preventDefault();
    suppressClickRef.current = shouldSuppressClickAfterOnlineDrag(true);
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 350);

    const target = getDropTargetFromPoint({ x: event.clientX, y: event.clientY });

    if (session.source.sourceType === 'rackTile') {
      const rackTileCommand = resolveOnlineRackTileDragCommand(session.source, target);
      const tileId = session.source.tileId;

      if (!rackTileCommand || !tileId) {
        setMessage('Dieser Stein kann nicht bewegt werden.');
        flushDeferredGame();
        return;
      }

      if (rackTileCommand === 'reorderRack' && target.type === 'rack') {
        setRackLayout((current) => moveTileInRack(current, tileId, target.position));
        flushDeferredGame();
        return;
      }

      if (rackTileCommand === 'discardTile') {
        discardTileAction(tileId);
        return;
      }

      if (rackTileCommand === 'discardAndDeclareWin') {
        declareVisibleWinAction(tileId);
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
    setDragPreview(null);
    setDragTarget({ type: 'none' });
    flushDeferredGame();
  }

  function cleanupPointerListeners() {
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerup', handlePointerUp);
    window.removeEventListener('pointercancel', handlePointerCancel);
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

    const nearbyRackTarget = getNearbyRackDropTarget(position);

    if (nearbyRackTarget) {
      return nearbyRackTarget;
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

  function flushDeferredGame() {
    const deferredGame = deferredGameRef.current;

    if (!deferredGame) {
      return;
    }

    deferredGameRef.current = null;
    applyGameView(deferredGame);
  }

  useEffect(() => {
    return () => {
      cleanupPointerListeners();
    };
  // Pointer cleanup must run on unmount for whichever drag handler instance registered listeners.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="okey-page">
      <section className="okey-page-shell max-w-6xl">
        <div className="okey-glass-card flex flex-wrap items-center justify-between gap-4 rounded-[1.5rem] p-4 sm:p-5">
          <div>
            <p className="okey-eyebrow">Online-Spiel</p>
            <h1 className="mt-1 text-3xl font-black tracking-tight text-[#23180f]">{game?.roomCode ?? gameId}</h1>
            <p className="mt-2 text-xs font-black uppercase tracking-[0.12em] text-[#72573d]" aria-live="polite">
              Verbindung: {realtime.status}
            </p>
          </div>
          <Link className="okey-button-secondary inline-flex items-center justify-center px-4 py-2 text-sm" href="/online">
            Online-Lobby
          </Link>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-4">
          {game?.players.map((player) => (
            <div
              key={player.id}
              className={[
                'okey-card rounded-[1.1rem] p-3',
                player.id === game.activePlayerId ? 'ring-2 ring-[#20b9a7]/70' : '',
              ].join(' ')}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-black text-[#23180f]">{player.name}</p>
                <span className={['rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wide', player.connected ? 'bg-[#0c7a62]/12 text-[#07523f]' : 'bg-[#b9312d]/10 text-[#8e2a25]'].join(' ')}>
                  {player.connected ? 'online' : 'getrennt'}
                </span>
              </div>
              <p className="text-xs font-semibold text-[#72573d]">
                Platz {player.seatIndex + 1} · {player.handCount} Steine
              </p>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-4">
          {tableState && tableHuman && self ? (
            <GameTable
              state={tableState}
              humanPlayer={tableHuman}
              sortedHumanTiles={self.hand}
              selectedTileId={selectedTileId}
              canDraw={!busy && canDraw}
              canTakeDiscard={!busy && canTakeDiscard}
              canDiscard={!busy && canDiscard}
              canDropRackTile={!busy && canDropRackTile}
              previousPlayerId={game?.takeableDiscard.playerId ?? ''}
              onDraw={() => runClickAlternative(drawFromPileAction)}
              onTakeDiscard={() => runClickAlternative(takePreviousDiscardAction)}
              onDiscardSelected={() => runClickAlternative(discardSelectedAction)}
              onDeclareWin={() => runClickAlternative(declareSelectedWinAction)}
              onStartDrawDrag={startDrawPileDrag}
              onStartDiscardDrag={startPreviousDiscardDrag}
              activeDropTarget={dragTarget}
              humanRack={
                <TileRack
                  tiles={self.hand}
                  selectedTileId={selectedTileId}
                  disabled={busy || !isOwnTurn || game?.phase !== 'waitingForDiscard'}
                  invalidTileIds={invalidTileIds}
                  layout={rackLayout}
                  onSelect={(tileId) => {
                    setSelectedTileId((current) => (current === tileId ? null : tileId));
                    setInvalidTileIds([]);
                  }}
                  onLayoutChange={(layout) => {
                    setRackLayout(layout);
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
          <div className="okey-card rounded-[1.25rem] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="okey-eyebrow">Aktionen</p>
                <p className="text-xs font-semibold text-[#72573d]">Version {game?.version ?? '-'} · {game?.phase ?? 'laden'}</p>
              </div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <button
                className="okey-button w-full px-4 py-3 text-sm"
                disabled={!canDiscard}
                onClick={discardSelectedAction}
              >
                Ausgewaehlten Stein ablegen
              </button>
              <button
                className="okey-button-secondary w-full px-4 py-3 text-sm"
                disabled={!canDiscard}
                onClick={declareSelectedWinAction}
              >
                Ablegen und Okey melden
              </button>
            </div>
          </div>
        </div>
        <p className="mt-3 min-h-5 text-sm font-semibold text-[#b9312d]" aria-live="polite">
          {message}
        </p>
        {dragPreview ? <OnlineDragPreview preview={dragPreview} /> : null}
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

function getRackIndexFromPoint(row: HTMLElement, x: number): number {
  const tileElements = [...row.querySelectorAll<HTMLElement>('[data-tile-id]')];

  for (const [index, tileElement] of tileElements.entries()) {
    const rect = tileElement.getBoundingClientRect();

    if (x < rect.left + rect.width / 2) {
      return index;
    }
  }

  return tileElements.length;
}

function getNearbyRackDropTarget(position: PointerPosition): TableDropTarget | null {
  const tolerancePx = 44;
  const rows = [...document.querySelectorAll<HTMLElement>('[data-rack-row]')];

  for (const row of rows) {
    const rect = row.getBoundingClientRect();
    const isInsideExpandedRack =
      position.x >= rect.left - tolerancePx &&
      position.x <= rect.right + tolerancePx &&
      position.y >= rect.top - tolerancePx &&
      position.y <= rect.bottom + tolerancePx;

    if (isInsideExpandedRack) {
      return {
        type: 'rack',
        position: {
          row: Number(row.dataset.rackRow) === 0 ? 0 : 1,
          index: getRackIndexFromPoint(row, position.x),
        },
      };
    }
  }

  return null;
}

function scrollWindowForDrag(position: PointerPosition): void {
  const edgeSize = 96;
  const maxStep = 180;
  const rackRow = document.querySelector<HTMLElement>('[data-rack-row]');

  if (position.y > window.innerHeight - edgeSize) {
    const rackRect = rackRow?.getBoundingClientRect();
    const step = rackRect && rackRect.top > position.y - rackRect.height / 2
      ? Math.min(maxStep, Math.max(24, rackRect.top - position.y + rackRect.height / 2))
      : 24;

    window.scrollBy({ top: step, behavior: 'auto' });
    return;
  }

  if (position.y < edgeSize) {
    const rackRect = rackRow?.getBoundingClientRect();
    const step = rackRect && rackRect.bottom < position.y + rackRect.height / 2
      ? Math.min(maxStep, Math.max(24, position.y - rackRect.bottom + rackRect.height / 2))
      : 24;

    window.scrollBy({ top: -step, behavior: 'auto' });
  }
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
  const data = (await response.json()) as T & { error?: { message: string } };

  if (!response.ok) {
    throw new Error(data.error?.message ?? 'Die Anfrage ist fehlgeschlagen.');
  }

  return data;
}
