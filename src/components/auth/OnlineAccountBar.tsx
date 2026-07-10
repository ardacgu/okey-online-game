'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { de } from '@/i18n/de';
import { useAuth } from './AuthProvider';
import { OnlineAvatarBadge } from './OnlineAvatarBadge';
import { OnlineCurrencyBadge } from './OnlineCurrencyBadge';
import { loadOnlineShopReadModel } from '@/online/client/online-shop-client';

type OnlineAccountBarProps = Readonly<{
  guestAccess: boolean;
  onResetGuestAccess: () => void;
}>;

export function OnlineAccountBar({ guestAccess, onResetGuestAccess }: OnlineAccountBarProps) {
  const { user, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [balance, setBalance] = useState(0);
  const [avatarId, setAvatarId] = useState('avatar-simit');
  const [frameId, setFrameId] = useState('frame-wood');
  const userId = user?.id;

  useEffect(() => {
    if (!userId) {
      return;
    }

    let disposed = false;

    async function refreshAccountShopState() {
      try {
        const shop = await loadOnlineShopReadModel();

        if (disposed) {
          return;
        }

        setBalance(shop.coinBalance);
        setAvatarId(shop.items.find((item) => item.category === 'avatar' && item.selected)?.id ?? 'avatar-simit');
        setFrameId(shop.items.find((item) => item.category === 'frame' && item.selected)?.id ?? 'frame-wood');
      } catch {
        // The lobby remains usable when optional account cosmetics cannot load.
      }
    }

    void refreshAccountShopState();
    window.addEventListener('focus', refreshAccountShopState);

    return () => {
      disposed = true;
      window.removeEventListener('focus', refreshAccountShopState);
    };
  }, [userId]);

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

  return <OnlineAccountBarView
    avatarId={user ? avatarId : 'avatar-simit'}
    balance={user ? balance : 0}
    busy={busy}
    error={error}
    frameId={user ? frameId : 'frame-wood'}
    guestAccess={guestAccess}
    onLogout={() => void logout()}
    onResetGuestAccess={onResetGuestAccess}
    user={user}
  />;
}

export function OnlineAccountBarView({
  user,
  guestAccess,
  balance,
  avatarId,
  frameId,
  busy,
  error,
  onLogout,
  onResetGuestAccess,
}: Readonly<{
  user: { displayName: string } | null;
  guestAccess: boolean;
  balance: number;
  avatarId: string;
  frameId: string;
  busy: boolean;
  error: string;
  onLogout: () => void;
  onResetGuestAccess: () => void;
}>) {
  return (
    <aside className="okey-online-account-bar" aria-label={de.auth.onlineAccountStatus}>
      <OnlineAvatarBadge avatarId={avatarId} frameId={frameId} guest={!user} />
      <div className="okey-online-account-identity">
        <span>{user ? de.auth.signedInAs : de.auth.onlineGuest}</span>
        <strong>{user?.displayName ?? 'Gast'}</strong>
      </div>
      <OnlineCurrencyBadge balance={balance} />
      <nav className="okey-online-account-actions" aria-label="Kontomenü">
        {user ? <Link href="/profile">{de.auth.profile}</Link> : null}
        {user ? (
          <button type="button" disabled={busy} onClick={onLogout}>{busy ? de.auth.loggingOut : de.auth.logout}</button>
        ) : (
          <button type="button" disabled={!guestAccess} onClick={onResetGuestAccess}>{de.auth.changeOnlineAccess}</button>
        )}
      </nav>
      {error ? <small role="alert">{error}</small> : null}
    </aside>
  );
}
