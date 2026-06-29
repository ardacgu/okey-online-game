'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ensureOnlineIdentity,
  onlineAuthHeaders,
  readOnlineIdentity,
  saveOnlineProfileBestEffort,
  type OnlineClientIdentity,
} from './online-auth-client';
import { submitRoomRequestWithProfileSave } from './online-lobby-flow';
import { formatOnlineErrorMessage } from './online-error-message';
import { OnlineShopPreview } from './OnlineShopPreview';
import { useMobileDebug } from '@/components/debug/use-mobile-debug';

const profileRequestTimeoutMs = 900;

declare global {
  interface Window {
    __okeyOnlineLobbyReady?: boolean;
  }
}

export function OnlineLobby() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState('Spieler');
  const [roomCode, setRoomCode] = useState('');
  const [message, setMessage] = useState('');
  const [profileNotice, setProfileNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingAction, setPendingAction] = useState<'create' | 'join' | null>(null);
  const displayNameDirtyRef = useRef(false);
  const mobileDebug = useMobileDebug();
  const { markMounted, record } = mobileDebug;

  useEffect(() => {
    window.__okeyOnlineLobbyReady = true;
    window.dispatchEvent(new Event('okey-online-lobby-ready'));
    markMounted('onlineLobby', 'OnlineLobby mounted: yes');
    record('OnlineLobby ready: yes');
  }, [markMounted, record]);

  useEffect(() => {
    let disposed = false;

    async function loadStoredProfileName() {
      const identity = await readOnlineIdentity();

      if (!identity) {
        return;
      }

      const data = await readStoredProfile(identity);

      if (!disposed && !displayNameDirtyRef.current) {
        if (data) {
          setDisplayName(data.profile.displayName);
        } else {
          setProfileNotice('Name konnte nicht geladen werden. Du kannst trotzdem spielen.');
        }
      }
    }

    void loadStoredProfileName().catch(() => undefined);

    return () => {
      disposed = true;
    };
  }, []);

  useEffect(() => {
    if (!profileNotice) {
      return;
    }

    const timeoutId = window.setTimeout(() => setProfileNotice(''), 6000);

    return () => window.clearTimeout(timeoutId);
  }, [profileNotice]);

  async function createRoom() {
    mobileDebug.record('Create button React handler reached');
    mobileDebug.record('Create room flow started');
    await run('create', async () => {
      const currentDisplayName = displayName.trim() || 'Spieler';
      const identity = await ensureOnlineIdentity(currentDisplayName);
      const data = await submitRoomRequestWithProfileSave({
        requestRoom: async () => {
          mobileDebug.record('Create room request started');
          const response = await fetch('/api/online/rooms', {
            method: 'POST',
            headers: onlineAuthHeaders(identity),
            body: JSON.stringify({ displayName: currentDisplayName }),
          });
          const data = await readApiResponse<{ room: { roomCode: string } }>(response);
          mobileDebug.record('Create room success');
          return data;
        },
        saveProfile: () => saveOnlineProfileBestEffort(identity, currentDisplayName),
        onProfileFailure: () => setProfileNotice('Name konnte nicht gespeichert werden. Das Spiel funktioniert trotzdem.'),
      });
      router.push('/online/room/' + data.room.roomCode);
    });
  }

  async function joinRoom() {
    mobileDebug.record('Lobby: Join-Room-Handler gestartet');
    await run('join', async () => {
      const currentDisplayName = displayName.trim() || 'Spieler';
      const identity = await ensureOnlineIdentity(currentDisplayName);
      const data = await submitRoomRequestWithProfileSave({
        requestRoom: async () => {
          mobileDebug.record('Lobby: Join-Room-Request gestartet');
          const response = await fetch('/api/online/rooms/join', {
            method: 'POST',
            headers: onlineAuthHeaders(identity),
            body: JSON.stringify({ roomCode, displayName: currentDisplayName }),
          });
          const data = await readApiResponse<{ room: { roomCode: string } }>(response);
          mobileDebug.record('Lobby: Join-Room-Request erfolgreich');
          return data;
        },
        saveProfile: () => saveOnlineProfileBestEffort(identity, currentDisplayName),
        onProfileFailure: () => setProfileNotice('Name konnte nicht gespeichert werden. Das Spiel funktioniert trotzdem.'),
      });
      router.push('/online/room/' + data.room.roomCode);
    });
  }

  async function run(actionName: 'create' | 'join', action: () => Promise<void>) {
    setBusy(true);
    setPendingAction(actionName);
    setMessage('');

    try {
      await action();
    } catch (error) {
      mobileDebug.record((actionName === 'create' ? 'Create room error: ' : 'Join room error: ') + getErrorMessage(error));
      setMessage(formatOnlineErrorMessage(error, actionName === 'create' ? 'roomCreate' : 'roomJoin'));
    } finally {
      setBusy(false);
      setPendingAction(null);
    }
  }

  return (
    <main className="okey-page">
      <section className="okey-page-shell okey-online-lobby-shell grid min-h-screen content-center gap-6 md:grid-cols-[minmax(0,1fr)_400px] md:items-center">
        <div className="okey-glass-card rounded-[1.5rem] p-5 sm:p-7">
          <p className="okey-eyebrow">Lokaler Online-Prototyp</p>
          <h1 className="mt-3 text-5xl font-black tracking-tight text-[#23180f] sm:text-6xl">Okey Online</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-[#5f452e]">
            Erstelle einen Raum, lade Mitspieler ein oder fuelle freie Plaetze mit Bots. Der Look bleibt derselbe
            wie im lokalen Spiel.
          </p>
          <OnlineShopPreview />
        </div>
        <div className="okey-card rounded-[1.25rem] p-5">
          <label className="block text-sm font-black text-[#3b2415]" htmlFor="displayName">
            Anzeigename
          </label>
          <input
            id="displayName"
            className="okey-input mt-2 w-full px-3 py-3 text-base"
            maxLength={24}
            value={displayName}
            onChange={(event) => {
              displayNameDirtyRef.current = true;
              setDisplayName(event.target.value);
            }}
          />
          <button
            className="okey-button mt-4 w-full px-4 py-3 text-sm"
            disabled={busy}
            onClick={createRoom}
          >
            {pendingAction === 'create' ? 'Raum wird erstellt ...' : 'Raum erstellen'}
          </button>
          <div className="mt-5 rounded-2xl border border-[#7a4b25]/12 bg-[#fff8ea]/45 p-3">
            <label className="block text-sm font-black text-[#3b2415]" htmlFor="roomCode">
              Raumcode
            </label>
            <input
              id="roomCode"
              className="okey-input mt-2 w-full px-3 py-3 text-center text-lg font-black uppercase tracking-wide"
              maxLength={8}
              value={roomCode}
              onChange={(event) => setRoomCode(event.target.value)}
            />
            <button
              className="okey-button-secondary mt-3 w-full px-4 py-3 text-sm"
              disabled={busy}
              onClick={joinRoom}
            >
            {pendingAction === 'join' ? 'Beitreten ...' : 'Raum beitreten'}
            </button>
          </div>
          <p className="mt-3 min-h-5 text-sm font-semibold text-[#b9312d]" aria-live="polite">
            {message}
          </p>
          <p className="min-h-5 text-xs font-medium text-[#7a5a2e]" aria-live="polite">
            {profileNotice}
          </p>
        </div>
      </section>
    </main>
  );
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'unbekannter Fehler';
}

async function readStoredProfile(identity: OnlineClientIdentity) {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), profileRequestTimeoutMs);

  try {
    const response = await fetch('/api/online/profiles', {
      headers: onlineAuthHeaders(identity),
      cache: 'no-store',
      signal: controller.signal,
    });

    return await readApiResponse<{ profile: { displayName: string } }>(response);
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

async function readApiResponse<T>(response: Response): Promise<T> {
  const data = (await response.json()) as T & { error?: { message: string } };

  if (!response.ok) {
    throw new Error(data.error?.message ?? 'Die Anfrage ist fehlgeschlagen.');
  }

  return data;
}
