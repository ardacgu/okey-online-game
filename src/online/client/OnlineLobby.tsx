'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ensureOnlineIdentity, onlineAuthHeaders, readOnlineIdentity } from './online-auth-client';

export function OnlineLobby() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState('Spieler');
  const [roomCode, setRoomCode] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const displayNameDirtyRef = useRef(false);

  useEffect(() => {
    let disposed = false;

    async function loadStoredProfileName() {
      const identity = await readOnlineIdentity();

      if (!identity) {
        return;
      }

      const response = await fetch('/api/online/profiles', {
        headers: onlineAuthHeaders(identity),
        cache: 'no-store',
      });
      const data = await readApiResponse<{ profile: { displayName: string } }>(response);

      if (!disposed && !displayNameDirtyRef.current) {
        setDisplayName(data.profile.displayName);
      }
    }

    void loadStoredProfileName().catch(() => undefined);

    return () => {
      disposed = true;
    };
  }, []);

  async function createRoom() {
    await run(async () => {
      const currentDisplayName = displayName;
      const identity = await ensureOnlineIdentity(currentDisplayName);
      const response = await fetch('/api/online/rooms', {
        method: 'POST',
        headers: onlineAuthHeaders(identity),
      });
      const data = await readApiResponse<{ room: { roomCode: string } }>(response);
      router.push('/online/room/' + data.room.roomCode);
    });
  }

  async function joinRoom() {
    await run(async () => {
      const currentDisplayName = displayName;
      const identity = await ensureOnlineIdentity(currentDisplayName);
      const response = await fetch('/api/online/rooms/join', {
        method: 'POST',
        headers: onlineAuthHeaders(identity),
        body: JSON.stringify({ roomCode }),
      });
      const data = await readApiResponse<{ room: { roomCode: string } }>(response);
      router.push('/online/room/' + data.room.roomCode);
    });
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage('');

    try {
      await action();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Die Aktion konnte nicht ausgefuehrt werden.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#e8f0ec] px-4 py-6 text-slate-950">
      <section className="mx-auto grid min-h-[calc(100vh-3rem)] max-w-5xl content-center gap-6 md:grid-cols-[1fr_360px] md:items-center">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Lokaler Online-Prototyp</p>
          <h1 className="mt-3 text-4xl font-black tracking-normal sm:text-5xl">Okey Online</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-700">
            Serverautoritatives Raumspiel mit Entwicklungsidentitaet, privaten Haenden und denselben Engine-Regeln wie das lokale Spiel.
          </p>
        </div>
        <div className="rounded-lg border border-emerald-900/10 bg-white p-4 shadow-xl shadow-emerald-950/10">
          <label className="block text-sm font-bold text-slate-800" htmlFor="displayName">
            Anzeigename
          </label>
          <input
            id="displayName"
            className="mt-2 w-full rounded-md border border-slate-300 px-3 py-3 text-base outline-none focus-visible:ring-4 focus-visible:ring-cyan-300"
            maxLength={24}
            value={displayName}
            onChange={(event) => {
              displayNameDirtyRef.current = true;
              setDisplayName(event.target.value);
            }}
          />
          <button
            className="mt-4 w-full rounded-md bg-slate-950 px-4 py-3 text-sm font-bold text-white outline-none hover:bg-slate-800 focus-visible:ring-4 focus-visible:ring-cyan-300 disabled:opacity-50"
            disabled={busy}
            onClick={createRoom}
          >
            Raum erstellen
          </button>
          <div className="mt-5 border-t border-slate-200 pt-4">
            <label className="block text-sm font-bold text-slate-800" htmlFor="roomCode">
              Raumcode
            </label>
            <input
              id="roomCode"
              className="mt-2 w-full rounded-md border border-slate-300 px-3 py-3 text-center text-lg font-black uppercase tracking-wide outline-none focus-visible:ring-4 focus-visible:ring-cyan-300"
              maxLength={8}
              value={roomCode}
              onChange={(event) => setRoomCode(event.target.value)}
            />
            <button
              className="mt-3 w-full rounded-md border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-950 outline-none hover:bg-slate-50 focus-visible:ring-4 focus-visible:ring-cyan-300 disabled:opacity-50"
              disabled={busy}
              onClick={joinRoom}
            >
              Raum beitreten
            </button>
          </div>
          <p className="mt-3 min-h-5 text-sm font-semibold text-rose-700" aria-live="polite">
            {message}
          </p>
        </div>
      </section>
    </main>
  );
}

async function readApiResponse<T>(response: Response): Promise<T> {
  const data = (await response.json()) as T & { error?: { message: string } };

  if (!response.ok) {
    throw new Error(data.error?.message ?? 'Die Anfrage ist fehlgeschlagen.');
  }

  return data;
}
