'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { OnlineLobby } from '@/online/client/OnlineLobby';
import { de } from '@/i18n/de';
import { useAuth } from './AuthProvider';
import { OnlineAccountBar } from './OnlineAccountBar';

export function OnlineAccessGate({ initialGuestAccess }: Readonly<{ initialGuestAccess: boolean }>) {
  const router = useRouter();
  const { status } = useAuth();
  const [guestAccess, setGuestAccess] = useState(initialGuestAccess);

  function chooseGuestAccess() {
    setGuestAccess(true);
    router.replace('/online?access=guest');
  }

  function resetGuestAccess() {
    setGuestAccess(false);
    router.replace('/online');
  }

  if (status === 'authenticated' || guestAccess) {
    return (
      <>
        <OnlineAccountBar guestAccess={guestAccess} onResetGuestAccess={resetGuestAccess} />
        <OnlineLobby guestAccess={guestAccess} />
      </>
    );
  }

  return (
    <main className="okey-page okey-online-access-page">
      <section className="okey-online-access-card" aria-labelledby="online-access-title">
        <p className="okey-eyebrow">{de.auth.onlineAccessEyebrow}</p>
        <h1 id="online-access-title">{de.auth.onlineAccessTitle}</h1>
        <p>{status === 'loading' ? de.auth.loading : de.auth.onlineAccessText}</p>
        <div className="okey-online-access-actions">
          <button className="okey-button" type="button" disabled={status === 'loading'} onClick={chooseGuestAccess}>
            {de.auth.playOnlineAsGuest}
          </button>
          <Link className="okey-button-secondary" href="/auth?mode=login&next=/online">{de.auth.login}</Link>
          <Link className="okey-button-ghost" href="/auth?mode=register&next=/online">{de.auth.register}</Link>
        </div>
        <Link className="okey-online-access-back" href="/">{de.auth.backHome}</Link>
      </section>
    </main>
  );
}
