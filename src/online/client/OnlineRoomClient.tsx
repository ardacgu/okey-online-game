'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { BotDifficulty } from '@/types/game';
import type { RoomView } from '../domain/types';
import { onlineAuthHeaders, readOnlineIdentity, type OnlineClientIdentity } from './online-auth-client';
import { useOnlineRealtime } from './useOnlineRealtime';

export function OnlineRoomClient({ roomCode }: { roomCode: string }) {
  const router = useRouter();
  const [identity, setIdentity] = useState<OnlineClientIdentity | null>(null);
  const [room, setRoom] = useState<RoomView | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const loadRoom = useCallback(async () => {
    const stored = await readOnlineIdentity();
    setIdentity(stored);

    if (!stored) {
      setMessage('Bitte erst auf der Online-Seite einen Namen waehlen.');
      return;
    }

    const response = await fetch('/api/online/rooms/' + roomCode, {
      headers: onlineAuthHeaders(stored),
      cache: 'no-store',
    });
    const data = await readApiResponse<{ room: RoomView }>(response);
    setRoom(data.room);

    if (data.room.gameId && data.room.status !== 'waiting') {
      router.push('/online/game/' + data.room.gameId);
    }
  }, [roomCode, router]);
  const realtime = useOnlineRealtime({
    roomId: room?.roomId ?? null,
    currentVersion: room?.updatedAt ?? null,
    onRefetch: loadRoom,
  });

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadRoom().catch((error) => setMessage(error instanceof Error ? error.message : 'Raum konnte nicht geladen werden.'));
    }, 0);
    const intervalId = window.setInterval(() => {
      void loadRoom().catch(() => undefined);
    }, realtime.pollingIntervalMs);

    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
    };
  }, [loadRoom, realtime.pollingIntervalMs]);

  async function run(action: () => Promise<void>) {
    if (!identity) {
      setMessage('Bitte erst eine lokale Identitaet erstellen.');
      return;
    }

    setBusy(true);
    setMessage('');

    try {
      await action();
      await loadRoom();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Die Aktion konnte nicht ausgefuehrt werden.');
    } finally {
      setBusy(false);
    }
  }

  async function post(path: string, body?: unknown) {
    if (!identity) {
      return;
    }

    const response = await fetch(path, {
      method: 'POST',
      headers: onlineAuthHeaders(identity),
      body: body ? JSON.stringify(body) : undefined,
    });
    await readApiResponse(response);
  }

  const isHost = room?.hostMemberId === room?.ownMemberId;

  return (
    <main className="min-h-screen bg-[#e8f0ec] px-4 py-6 text-slate-950">
      <section className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Online-Raum</p>
            <h1 className="text-4xl font-black tracking-normal">{roomCode}</h1>
          </div>
          <Link className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-bold" href="/online">
            Zur Lobby
          </Link>
        </div>
        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500" aria-live="polite">
          Verbindung: {realtime.status}
        </p>
        <div className="mt-6 grid gap-4 md:grid-cols-4">
          {room?.seats.map((seat) => (
            <div key={seat.seatIndex} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Platz {seat.seatIndex + 1}</p>
              <p className="mt-2 min-h-7 text-lg font-black">{seat.member?.displayName ?? 'Frei'}</p>
              <p className="text-sm text-slate-600">{seat.member?.type === 'bot' ? 'Bot ' + (seat.member.botDifficulty ?? 'medium') : seat.member ? 'Mensch' : 'Offen'}</p>
              <button
                className="mt-3 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-bold disabled:opacity-40"
                disabled={busy || Boolean(seat.member)}
                onClick={() => run(() => post('/api/online/rooms/' + roomCode + '/seat', { seatIndex: seat.seatIndex }))}
              >
                Setzen
              </button>
              {isHost && seat.member?.type === 'bot' ? (
                <button
                  className="mt-2 w-full rounded-md border border-rose-200 px-3 py-2 text-sm font-bold text-rose-700 disabled:opacity-40"
                  disabled={busy}
                  onClick={() => run(() => deleteBot(seat.seatIndex))}
                >
                  Bot entfernen
                </button>
              ) : null}
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          {(['easy', 'medium', 'hard'] as const).map((difficulty: BotDifficulty) => (
            <button
              key={difficulty}
              className="rounded-md border border-slate-300 bg-white px-4 py-3 text-sm font-bold disabled:opacity-40"
              disabled={busy || !isHost}
              onClick={() => run(() => post('/api/online/rooms/' + roomCode + '/bots', { difficulty }))}
            >
              Bot {difficulty}
            </button>
          ))}
          <button
            className="rounded-md bg-slate-950 px-5 py-3 text-sm font-bold text-white disabled:opacity-40"
            disabled={busy || !isHost || room?.seats.some((seat) => !seat.member)}
            onClick={() => run(() => post('/api/online/rooms/' + roomCode + '/start'))}
          >
            Spiel starten
          </button>
        </div>
        <p className="mt-4 min-h-5 text-sm font-semibold text-rose-700" aria-live="polite">
          {message}
        </p>
      </section>
    </main>
  );

  async function deleteBot(seatIndex: number) {
    if (!identity) {
      return;
    }

    const response = await fetch('/api/online/rooms/' + roomCode + '/bots', {
      method: 'DELETE',
      headers: onlineAuthHeaders(identity),
      body: JSON.stringify({ seatIndex }),
    });
    await readApiResponse(response);
  }
}

async function readApiResponse<T = unknown>(response: Response): Promise<T> {
  const data = (await response.json()) as T & { error?: { message: string } };

  if (!response.ok) {
    throw new Error(data.error?.message ?? 'Die Anfrage ist fehlgeschlagen.');
  }

  return data;
}
