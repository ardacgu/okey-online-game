'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { saveCurrentProfile } from '@/lib/auth/client';
import { useAuth } from '@/components/auth/AuthProvider';
import {
  ensureOnlineIdentity,
  onlineAuthHeaders,
  type OnlineClientIdentity,
} from './online-auth-client';
import { formatOnlineErrorMessage } from './online-error-message';
import { OnlineShopPreview } from './OnlineShopPreview';
import { useMobileDebug } from '@/components/debug/use-mobile-debug';

const profileRequestTimeoutMs = 900;

declare global {
  interface Window {
    __okeyOnlineLobbyReady?: boolean;
  }
}

type ProfileReadModel = Readonly<{
  profile: {
    displayName: string;
    isGuest?: boolean;
    requiresDisplayNameSetup?: boolean;
  };
}>;

type NameMode = 'loading' | 'guest' | 'profile' | 'setup';

export function OnlineLobby({ guestAccess }: Readonly<{ guestAccess: boolean }>) {
  const router = useRouter();
  const { status: authStatus, user, refreshProfile } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [setupDisplayName, setSetupDisplayName] = useState('');
  const [nameMode, setNameMode] = useState<NameMode>('loading');
  const [roomCode, setRoomCode] = useState('');
  const [message, setMessage] = useState('');
  const [profileNotice, setProfileNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [pendingAction, setPendingAction] = useState<'create' | 'join' | null>(null);
  const mobileDebug = useMobileDebug();
  const { markMounted, record } = mobileDebug;
  const roomActionsDisabled = busy || nameMode === 'loading' || nameMode === 'setup';

  useEffect(() => {
    window.__okeyOnlineLobbyReady = true;
    window.dispatchEvent(new Event('okey-online-lobby-ready'));
    markMounted('onlineLobby', 'OnlineLobby mounted: yes');
    record('OnlineLobby ready: yes');
  }, [markMounted, record]);

  useEffect(() => {
    let disposed = false;

    async function loadOnlineDisplayName() {
      if (authStatus === 'authenticated' && user) {
        const identity = await ensureOnlineIdentity();
        const data = await readStoredProfile(identity);

        if (disposed) {
          return;
        }

        if (data?.profile.requiresDisplayNameSetup) {
          setNameMode('setup');
          setDisplayName('');
          setSetupDisplayName('');
          setProfileNotice('Bitte lege einmalig deinen Spielernamen fest.');
          return;
        }

        setNameMode('profile');
        setDisplayName(data?.profile.displayName ?? user.displayName);
        setProfileNotice('');
        return;
      }

      if (!guestAccess) {
        return;
      }

      const identity = await ensureOnlineIdentity();
      const data = await readStoredProfile(identity);

      if (!disposed) {
        setNameMode('guest');
        setDisplayName(data?.profile.displayName ?? identity.developmentIdentity?.identity.displayName ?? 'Gast');
        setProfileNotice('');
      }
    }

    void loadOnlineDisplayName().catch(() => {
      if (disposed) {
        return;
      }

      setNameMode(authStatus === 'authenticated' ? 'setup' : 'guest');
      setDisplayName(user?.displayName ?? 'Gast');
      setProfileNotice('Name konnte nicht geladen werden. Du kannst trotzdem spielen.');
    });

    return () => {
      disposed = true;
    };
  }, [authStatus, guestAccess, user, user?.displayName]);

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
      assertDisplayNameReady();
      const identity = await ensureOnlineIdentity();
      mobileDebug.record('Create room request started');
      const data = await readApiResponse<{ room: { roomCode: string } }>(await fetch('/api/online/rooms', {
        method: 'POST',
        headers: onlineAuthHeaders(identity),
        body: JSON.stringify({}),
      }));
      mobileDebug.record('Create room success');
      router.push('/online/room/' + data.room.roomCode);
    });
  }

  async function saveProfileDisplayName() {
    setSavingProfile(true);
    setMessage('');
    setProfileNotice('');

    try {
      const profile = await saveCurrentProfile(setupDisplayName);
      await refreshProfile();
      setDisplayName(profile.displayName);
      setNameMode('profile');
      setProfileNotice('Name gespeichert. Du kannst jetzt Räume erstellen und beitreten.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Name konnte nicht gespeichert werden.');
    } finally {
      setSavingProfile(false);
    }
  }

  function assertDisplayNameReady() {
    if (nameMode === 'loading') {
      throw new Error('Name wird noch geladen.');
    }

    if (nameMode === 'setup') {
      throw new Error('Bitte lege zuerst deinen Spielernamen fest.');
    }
  }

  async function joinRoom() {
    mobileDebug.record('Lobby: Join-Room-Handler gestartet');
    await run('join', async () => {
      assertDisplayNameReady();
      const identity = await ensureOnlineIdentity();
      mobileDebug.record('Lobby: Join-Room-Request gestartet');
      const data = await readApiResponse<{ room: { roomCode: string } }>(await fetch('/api/online/rooms/join', {
        method: 'POST',
        headers: onlineAuthHeaders(identity),
        body: JSON.stringify({ roomCode }),
      }));
      mobileDebug.record('Lobby: Join-Room-Request erfolgreich');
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
    <main className="okey-page okey-online-page">
      <Link className="okey-online-back-button" href="/">← Zurück zur Startseite</Link>
      <section className="okey-page-shell okey-online-lobby-shell">
        <div className="okey-online-lobby-grid">
          <div className="okey-online-hero-panel">
            <p className="okey-eyebrow">Okey Online</p>
            <h1>Gemeinsam spielen.<br />Runden gewinnen.</h1>
            <p className="okey-online-hero-copy">
              Erstelle Räume, spiele mit Freunden oder Bots und sammle Münzen für deinen Avatar.
            </p>
            <div className="okey-online-feature-row" aria-label="Online-Funktionen">
              <span><strong>4</strong> Plätze</span>
              <span><strong>Live</strong> Räume</span>
              <span><strong>+ Coins</strong> für Siege</span>
            </div>
            <OnlineShopPreview />
          </div>
          <div className="okey-online-room-panel">
            <div className="okey-online-room-panel-heading">
              <p className="okey-eyebrow">Deine Runde</p>
              <h2>Spielraum öffnen</h2>
              <p>{nameMode === 'setup' ? 'Lege einmalig deinen Profilnamen fest.' : 'Raum starten oder mit Code beitreten.'}</p>
            </div>
            <div className="okey-online-field-group">
              <label htmlFor="displayName">Anzeigename</label>
              {nameMode === 'setup' ? (
                <>
                  <input
                    id="displayName"
                    className="okey-input w-full px-4 py-3 text-base"
                    maxLength={24}
                    placeholder="Dein Spielername"
                    value={setupDisplayName}
                    onChange={(event) => setSetupDisplayName(event.target.value)}
                  />
                  <button className="okey-button-secondary w-full px-4 py-3 text-sm" type="button" disabled={savingProfile} onClick={() => void saveProfileDisplayName()}>
                    {savingProfile ? 'Name wird gespeichert ...' : 'Namen speichern'}
                  </button>
                </>
              ) : (
                <>
                  <input
                    id="displayName"
                    className="okey-input w-full px-4 py-3 text-base"
                    readOnly
                    disabled
                    value={nameMode === 'loading' ? 'Name wird geladen ...' : displayName}
                  />
                  <p className="text-xs font-semibold text-[#7a5a2e]">
                    {nameMode === 'guest' ? 'Gäste erhalten automatisch einen Namen für diese Sitzung.' : 'Eingeloggte Spieler verwenden ihren gespeicherten Profilnamen.'}
                  </p>
                </>
              )}
            </div>
            <section className="okey-online-action-card okey-online-action-create" aria-labelledby="create-room-title">
              <div><span>01</span><h3 id="create-room-title">Neuen Raum erstellen</h3></div>
              <button className="okey-button w-full px-4 py-3 text-sm" disabled={roomActionsDisabled} onClick={createRoom}>
                {pendingAction === 'create' ? 'Raum wird erstellt ...' : 'Raum erstellen'}
              </button>
            </section>
            <div className="okey-online-divider"><span>oder</span></div>
            <section className="okey-online-action-card" aria-labelledby="join-room-title">
              <div><span>02</span><h3 id="join-room-title">Bestehendem Raum beitreten</h3></div>
              <label className="sr-only" htmlFor="roomCode">Raumcode</label>
              <input
                id="roomCode"
                className="okey-input w-full px-3 py-3 text-center text-lg font-black uppercase tracking-[0.16em]"
                maxLength={8}
                placeholder="RAUMCODE"
                value={roomCode}
                onChange={(event) => setRoomCode(event.target.value)}
              />
              <button className="okey-button-secondary w-full px-4 py-3 text-sm" disabled={roomActionsDisabled} onClick={joinRoom}>
                {pendingAction === 'join' ? 'Beitreten ...' : 'Raum beitreten'}
              </button>
            </section>
            <p className="mt-2 min-h-5 text-sm font-semibold text-[#b9312d]" aria-live="polite">{message}</p>
            <p className="min-h-5 text-xs font-medium text-[#7a5a2e]" aria-live="polite">{profileNotice}</p>
          </div>
        </div>
      </section>
    </main>
  );
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'unbekannter Fehler';
}

async function readStoredProfile(identity: OnlineClientIdentity): Promise<ProfileReadModel | null> {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), profileRequestTimeoutMs);

  try {
    const response = await fetch('/api/online/profiles', {
      headers: onlineAuthHeaders(identity),
      cache: 'no-store',
      signal: controller.signal,
    });

    return await readApiResponse<ProfileReadModel>(response);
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
