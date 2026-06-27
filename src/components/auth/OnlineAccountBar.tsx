'use client';

import Link from 'next/link';
import { useState } from 'react';
import { de } from '@/i18n/de';
import { useAuth } from './AuthProvider';
import { OnlineAvatarBadge } from './OnlineAvatarBadge';
import { OnlineCurrencyBadge } from './OnlineCurrencyBadge';

type OnlineAccountBarProps = Readonly<{
  guestAccess: boolean;
  onResetGuestAccess: () => void;
}>;

export function OnlineAccountBar({ guestAccess, onResetGuestAccess }: OnlineAccountBarProps) {
  const { user, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function logout() {
    setBusy(true);
    setError('');

    try {
      await signOut();
      onResetGuestAccess();
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : de.auth.logoutError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="okey-online-account-bar" aria-label={de.auth.onlineAccountStatus}>
      <OnlineAvatarBadge guest={!user} />
      <span>{user ? <>{de.auth.signedInAs} <strong>{user.displayName}</strong></> : de.auth.onlineGuest}</span>
      <OnlineCurrencyBadge />
      {user ? <Link href="/profile">{de.auth.profile}</Link> : null}
      {user ? (
        <button type="button" disabled={busy} onClick={logout}>{busy ? de.auth.loggingOut : de.auth.logout}</button>
      ) : (
        <button type="button" disabled={!guestAccess} onClick={onResetGuestAccess}>{de.auth.changeOnlineAccess}</button>
      )}
      {error ? <small role="alert">{error}</small> : null}
    </aside>
  );
}
