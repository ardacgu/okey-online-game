'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getTileShortLabel } from '@/lib/tile-format';
import { createRackLayout, removeTileFromRack, type RackLayout } from '@/lib/rack-layout';
import { TileRack } from '@/components/game/TileRack';
import type { PlayerGameView, PlayerGameViewResponse, PrivatePlayerView } from '../domain/types';
import { onlineAuthHeaders, readOnlineIdentity, type OnlineClientIdentity } from './online-auth-client';
import { useOnlineRealtime } from './useOnlineRealtime';

type CommandType = 'drawFromPile' | 'takePreviousDiscard' | 'discardTile' | 'discardAndDeclareWin';

export function OnlineGameClient({ gameId }: { gameId: string }) {
  const [identity, setIdentity] = useState<OnlineClientIdentity | null>(null);
  const [game, setGame] = useState<PlayerGameViewResponse | null>(null);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [rackLayout, setRackLayout] = useState<RackLayout>({ rows: [[], []], groupBoundaries: [[], []] });
  const [invalidTileIds, setInvalidTileIds] = useState<readonly string[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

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
    setGame(data.game);
    const selfPlayer = data.game.players.find((player) => player.id === data.game.selfPlayerId);

    if (selfPlayer && hasHand(selfPlayer)) {
      setRackLayout((current) => createRackLayout(selfPlayer.hand, current));
    }
  }, [gameId]);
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

  async function sendCommand(type: CommandType, tileId?: string) {
    if (!identity || !game) {
      return;
    }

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
      setGame(data.game);
      setSelectedTileId(null);
      setInvalidTileIds([]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Der Spielzug wurde abgelehnt.');
      if (type === 'discardAndDeclareWin' && tileId) {
        setInvalidTileIds(removeTileFromRack(rackLayout, tileId).rows.flat());
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#e8f0ec] px-3 py-4 text-slate-950">
      <section className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Online-Spiel</p>
            <h1 className="text-3xl font-black tracking-normal">{game?.roomCode ?? gameId}</h1>
          </div>
          <Link className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-bold" href="/online">
            Online-Lobby
          </Link>
        </div>
        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-600" aria-live="polite">
          Verbindung: {realtime.status}
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-4">
          {game?.players.map((player) => (
            <div key={player.id} className={player.id === game.activePlayerId ? 'rounded-lg border-2 border-cyan-500 bg-white p-3' : 'rounded-lg border border-slate-200 bg-white p-3'}>
              <p className="text-sm font-black">{player.name}</p>
              <p className="text-xs font-semibold text-slate-600">
                Platz {player.seatIndex + 1} · {player.handCount} Steine · {player.connected ? 'online' : 'getrennt'}
              </p>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_260px]">
          <div className="rounded-lg border border-emerald-900/20 bg-[#0f6a49] p-4 text-white shadow-xl shadow-emerald-950/10">
            <div className="grid gap-3 sm:grid-cols-3">
              <button
                className="min-h-24 rounded-md border border-white/20 bg-white/10 px-3 py-3 text-sm font-black outline-none focus-visible:ring-4 focus-visible:ring-cyan-300 disabled:opacity-40"
                disabled={busy || !isOwnTurn || game?.phase !== 'waitingForDraw'}
                onClick={() => sendCommand('drawFromPile')}
              >
                Ziehstapel
                <span className="block text-2xl">{game?.drawPileCount ?? 0}</span>
              </button>
              <button
                className="min-h-24 rounded-md border border-white/20 bg-white/10 px-3 py-3 text-sm font-black outline-none focus-visible:ring-4 focus-visible:ring-cyan-300 disabled:opacity-40"
                disabled={busy || !isOwnTurn || game?.phase !== 'waitingForDraw' || !(game?.takeableDiscard?.canTake ?? false)}
                onClick={() => sendCommand('takePreviousDiscard')}
              >
                Vorherige Ablage
                <span className="block text-2xl">{findPreviousDiscardLabel(game)}</span>
                <span className="mt-1 block text-xs text-white/65">{findPreviousDiscardOwner(game)}</span>
              </button>
              <div className="min-h-24 rounded-md border border-white/20 bg-white/10 px-3 py-3">
                <p className="text-sm font-black">Letzte Aktion</p>
                <p className="mt-2 text-sm text-white/80">{game?.lastAction.message ?? 'Warte auf Spielstand.'}</p>
              </div>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-4">
              {game?.discardPiles.map((pile) => (
                <div key={pile.playerId} className="rounded-md bg-black/15 p-3">
                  <p className="text-xs font-bold uppercase text-white/65">Ablage</p>
                  <p className="mt-1 text-xl font-black">{pile.topTile ? getTileShortLabel(pile.topTile) : '-'}</p>
                  <p className="text-xs text-white/65">{pile.count} Steine</p>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-sm font-black">Aktionen</p>
            <button
              className="mt-3 w-full rounded-md bg-slate-950 px-4 py-3 text-sm font-bold text-white disabled:opacity-40"
              disabled={busy || !isOwnTurn || game?.phase !== 'waitingForDiscard' || !selectedTile}
              onClick={() => selectedTile && sendCommand('discardTile', selectedTile.id)}
            >
              Ausgewaehlten Stein ablegen
            </button>
            <button
              className="mt-2 w-full rounded-md border border-slate-300 px-4 py-3 text-sm font-bold disabled:opacity-40"
              disabled={busy || !isOwnTurn || game?.phase !== 'waitingForDiscard' || !selectedTile}
              onClick={() => selectedTile && sendCommand('discardAndDeclareWin', selectedTile.id)}
            >
              Ablegen und Okey melden
            </button>
            <p className="mt-3 text-sm text-slate-600" aria-live="polite">
              Version {game?.version ?? '-'} · {game?.phase ?? 'laden'}
            </p>
          </div>
        </div>
        <div className="mt-4 rounded-lg border border-slate-200 bg-white p-3">
          {self ? (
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
            />
          ) : (
            <p className="px-1 text-sm font-black">Meine Hand</p>
          )}
        </div>
        <p className="mt-3 min-h-5 text-sm font-semibold text-rose-700" aria-live="polite">
          {message}
        </p>
      </section>
    </main>
  );
}

function hasHand(player: PlayerGameView): player is PrivatePlayerView {
  return 'hand' in player;
}

function findPreviousDiscardLabel(game: PlayerGameViewResponse | null): string {
  return game?.takeableDiscard?.topTile ? getTileShortLabel(game.takeableDiscard.topTile) : '-';
}

function findPreviousDiscardOwner(game: PlayerGameViewResponse | null): string {
  const previousPlayer = game?.players.find((player) => player.id === game.takeableDiscard?.playerId);

  return previousPlayer ? previousPlayer.name : 'links';
}

async function readApiResponse<T = unknown>(response: Response): Promise<T> {
  const data = (await response.json()) as T & { error?: { message: string } };

  if (!response.ok) {
    throw new Error(data.error?.message ?? 'Die Anfrage ist fehlgeschlagen.');
  }

  return data;
}
