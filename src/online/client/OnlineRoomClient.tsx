'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { BotDifficulty } from '@/types/game';
import { OnlineAvatarBadge } from '@/components/auth/OnlineAvatarBadge';
import type { RoomMemberView, RoomView } from '../domain/types';
import { onlineAuthHeaders, readOnlineIdentity, type OnlineClientIdentity } from './online-auth-client';
import { formatOnlineErrorMessage, type OnlineErrorContext } from './online-error-message';
import { useOnlineRealtime } from './useOnlineRealtime';

type RoomAction = 'seat' | 'botAdd' | 'botRemove' | 'start' | 'leave';
type RoomMutationResult = Readonly<{
  room?: RoomView | null;
  game?: Readonly<{ gameId: string }> | null;
}>;

export function OnlineRoomClient({ roomCode }: { roomCode: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [identity, setIdentity] = useState<OnlineClientIdentity | null>(null);
  const [room, setRoom] = useState<RoomView | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingAction, setPendingAction] = useState<RoomAction | null>(null);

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

    if (data.room.gameId && data.room.status === 'playing' && searchParams.get('view') !== 'lobby') {
      router.push('/online/game/' + data.room.gameId);
    }
  }, [roomCode, router, searchParams]);
  const realtime = useOnlineRealtime({
    roomId: room?.roomId ?? null,
    currentVersion: room?.updatedAt ?? null,
    onRefetch: loadRoom,
  });

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadRoom().catch((error) => setMessage(formatOnlineErrorMessage(error, 'roomLoad')));
    }, 0);
    const intervalId = window.setInterval(() => {
      void loadRoom().catch(() => undefined);
    }, realtime.pollingIntervalMs);

    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
    };
  }, [loadRoom, realtime.pollingIntervalMs]);

  async function run(actionName: Exclude<RoomAction, 'leave'>, action: () => Promise<RoomMutationResult | null | void>) {
    if (!identity) {
      setMessage('Bitte erst eine lokale Identitaet erstellen.');
      return;
    }

    setBusy(true);
    setPendingAction(actionName);
    setMessage('');

    try {
      const result = await action();
      if (result?.room) {
        setRoom(result.room);

        if (result.room.gameId && result.room.status === 'playing' && searchParams.get('view') !== 'lobby') {
          router.push('/online/game/' + result.room.gameId);
        }
      } else {
        await loadRoom();
      }
    } catch (error) {
      setMessage(formatOnlineErrorMessage(error, getRoomActionContext(actionName)));
    } finally {
      setBusy(false);
      setPendingAction(null);
    }
  }

  async function post<T = unknown>(path: string, body?: unknown): Promise<T | null> {
    if (!identity) {
      return null;
    }

    const response = await fetch(path, {
      method: 'POST',
      headers: onlineAuthHeaders(identity),
      body: body ? JSON.stringify(body) : undefined,
    });
    return await readApiResponse<T>(response);
  }

  async function leaveRoom() {
    if (!identity) {
      setMessage('Bitte erst eine lokale Identitaet erstellen.');
      return;
    }

    setBusy(true);
    setPendingAction('leave');
    setMessage('');

    try {
      await post('/api/online/rooms/' + roomCode + '/leave');
      router.replace('/online');
    } catch (error) {
      setMessage(formatOnlineErrorMessage(error, 'roomLeave'));
    } finally {
      setBusy(false);
      setPendingAction(null);
    }
  }

  const isHost = room?.hostMemberId === room?.ownMemberId;
  const canManageLobby = room?.status === 'waiting';
  const canStartGame = Boolean(isHost && (room?.status === 'waiting' || room?.status === 'finished') && !room?.seats.some((seat) => !seat.member));
  const canResumeGame = Boolean(room?.status === 'playing' && room.gameId);

  return (
    <main className="okey-page">
      <section className="okey-page-shell">
        <div className="okey-glass-card flex flex-wrap items-center justify-between gap-4 rounded-[1.5rem] p-4 sm:p-5">
          <div>
            <p className="okey-eyebrow">Online-Raum</p>
            <h1 className="okey-room-code mt-2 inline-flex rounded-2xl px-4 py-2 text-4xl font-black tracking-[0.12em] text-[#23180f]">{roomCode}</h1>
            <p className="mt-3 text-xs font-black uppercase tracking-[0.12em] text-[#72573d]" aria-live="polite">
              Verbindung: {realtime.status}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canResumeGame ? (
              <Link className="okey-button inline-flex items-center justify-center px-4 py-2 text-sm" href={'/online/game/' + room?.gameId}>
                Zum Spiel
              </Link>
            ) : null}
            <Link className="okey-button-secondary inline-flex items-center justify-center px-4 py-2 text-sm" href="/online">
              Zur Lobby
            </Link>
            <button className="okey-button-ghost px-4 py-2 text-sm text-[#b9312d]" disabled={busy} onClick={() => void leaveRoom()}>
              {pendingAction === 'leave' ? 'Raum wird verlassen ...' : 'Raum verlassen'}
            </button>
          </div>
        </div>
        <div className="mt-6 grid gap-4 md:grid-cols-4">
          {room?.seats.map((seat) => (
            <div key={seat.seatIndex} className="okey-card rounded-[1.25rem] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-black uppercase tracking-[0.12em] text-[#72573d]">Platz {seat.seatIndex + 1}</p>
                <span className={['rounded-full px-2 py-1 text-[10px] font-black uppercase tracking-wide', seat.member ? 'bg-[#0c7a62]/12 text-[#07523f]' : 'bg-[#b9312d]/10 text-[#8e2a25]'].join(' ')}>
                  {seat.member ? 'besetzt' : 'frei'}
                </span>
              </div>
              <OnlineRoomSeatIdentity member={seat.member} />
              <p className="text-sm font-semibold text-[#72573d]">{seat.member?.type === 'bot' ? 'Bot ' + (seat.member.botDifficulty ?? 'medium') : seat.member ? 'Mensch' : 'Offen'}</p>
              <button
                className="okey-button-secondary mt-3 w-full px-3 py-2 text-sm"
                disabled={busy || !canManageLobby || Boolean(seat.member)}
                onClick={() => run('seat', () => post('/api/online/rooms/' + roomCode + '/seat', { seatIndex: seat.seatIndex }))}
              >
                {pendingAction === 'seat' ? 'Platz wird gewählt ...' : 'Setzen'}
              </button>
              {isHost && seat.member?.type === 'bot' ? (
                <button
                  className="okey-button-ghost mt-2 w-full px-3 py-2 text-sm text-[#b9312d]"
                  disabled={busy || !canManageLobby}
                  onClick={() => run('botRemove', () => deleteBot(seat.seatIndex))}
                >
                  {pendingAction === 'botRemove' ? 'Bot wird entfernt ...' : 'Bot entfernen'}
                </button>
              ) : null}
            </div>
          ))}
        </div>
        <div className="okey-card mt-5 flex flex-wrap gap-3 rounded-[1.25rem] p-3">
          {(['easy', 'medium', 'hard'] as const).map((difficulty: BotDifficulty) => (
            <button
              key={difficulty}
              className="okey-button-secondary px-4 py-3 text-sm"
              disabled={busy || !isHost || !canManageLobby}
              onClick={() => run('botAdd', () => post('/api/online/rooms/' + roomCode + '/bots', { difficulty }))}
            >
              {pendingAction === 'botAdd' ? 'Bot wird hinzugefügt ...' : 'Bot ' + difficulty}
            </button>
          ))}
          <button
            className="okey-button px-5 py-3 text-sm sm:ml-auto"
            disabled={busy || !canStartGame}
            onClick={() => run('start', () => post('/api/online/rooms/' + roomCode + '/start'))}
          >
            {pendingAction === 'start' ? 'Spiel startet ...' : room?.status === 'finished' ? 'Neue Partie starten' : 'Spiel starten'}
          </button>
        </div>
        {room?.status === 'finished' ? (
          <p className="mt-4 text-sm font-semibold text-[#72573d]" aria-live="polite">
            {isHost ? 'Das Spiel ist beendet. Du kannst mit denselben Mitspielern eine neue Partie starten.' : 'Das Spiel ist beendet. Die Raumleitung kann eine neue Partie starten.'}
          </p>
        ) : null}
        {canResumeGame ? (
          <p className="mt-4 text-sm font-semibold text-[#72573d]" aria-live="polite">
            Die Partie laeuft weiter. Mit dem Button Zum Spiel kannst du jederzeit zurueckkehren.
          </p>
        ) : null}
        <p className="mt-4 min-h-5 text-sm font-semibold text-[#b9312d]" aria-live="polite">
          {message}
        </p>
      </section>
    </main>
  );

  async function deleteBot(seatIndex: number): Promise<RoomMutationResult | null> {
    if (!identity) {
      return null;
    }

    const response = await fetch('/api/online/rooms/' + roomCode + '/bots', {
      method: 'DELETE',
      headers: onlineAuthHeaders(identity),
      body: JSON.stringify({ seatIndex }),
    });
    return await readApiResponse<RoomMutationResult>(response);
  }
}

export function OnlineRoomSeatIdentity({ member }: Readonly<{ member: RoomMemberView | null }>) {
  return (
    <div className="mt-3 flex min-h-8 items-center gap-3">
      {member?.type === 'human' && member.publicShopSelection ? (
        <OnlineAvatarBadge
          avatarId={member.publicShopSelection.activeAvatar}
          frameId={member.publicShopSelection.activeFrame}
        />
      ) : null}
      <p className="text-xl font-black text-[#23180f]">{member?.displayName ?? 'Frei'}</p>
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

function getRoomActionContext(action: Exclude<RoomAction, 'leave'>): OnlineErrorContext {
  return action === 'start' ? 'gameStart' : 'roomAction';
}
