'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { de } from '@/i18n/de';
import { logoutCurrentUser, saveCurrentProfile } from '@/lib/auth/client';
import { useAuth } from './AuthProvider';
import { ProfileInventory } from './ProfileInventory';

export function ProfileForm() {
  const router = useRouter();
  const { status, user, refreshProfile } = useAuth();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleting, setDeleting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const displayName = new FormData(event.currentTarget).get('displayName');
    setBusy(true);
    setMessage('');
    setError('');

    try {
      await saveCurrentProfile(typeof displayName === 'string' ? displayName : '');
      await refreshProfile();
      setMessage(de.auth.profileSaved);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : de.auth.profileSaveError);
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDeleting(true);
    setMessage('');
    setError('');

    try {
      const response = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          reason: deleteReason || 'Account durch Nutzer gelöscht',
          confirmation: deleteConfirmation,
        }),
      });
      const data = (await response.json()) as { error?: { message?: string } };

      if (!response.ok) {
        throw new Error(data.error?.message ?? 'Account konnte nicht gelöscht werden.');
      }

      await logoutCurrentUser().catch(() => undefined);
      router.replace('/');
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Account konnte nicht gelöscht werden.');
    } finally {
      setDeleting(false);
    }
  }

  if (status === 'loading') {
    return <div className="okey-auth-card" aria-live="polite">{de.auth.loading}</div>;
  }

  if (!user) {
    return (
      <div className="okey-auth-card">
        <h1>{de.auth.profile}</h1>
        <p>{de.auth.profileLoginRequired}</p>
        <Link className="okey-button" href="/auth?mode=login&next=/online">{de.auth.login}</Link>
        <Link className="okey-button-ghost" href="/online">{de.auth.backOnline}</Link>
      </div>
    );
  }

  return (
    <div className="okey-auth-card okey-profile-card">
      <header className="okey-profile-header">
        <div>
          <p className="okey-eyebrow">{de.auth.account}</p>
          <h1>{de.auth.profile}</h1>
        </div>
        <Link href="/online">← {de.auth.backOnline}</Link>
      </header>
      <div className="okey-profile-layout">
        <ProfileInventory displayName={user.displayName} />
        <section className="okey-profile-edit-panel" aria-labelledby="profile-edit-title">
          <p className="okey-eyebrow">Spielerprofil</p>
          <h2 id="profile-edit-title">{de.auth.editProfileName}</h2>
          <p className="okey-online-profile-email">{user.email}</p>
          {user.displayNameLocked ? (
            <div className="okey-auth-form">
              <label>
                <span>{de.auth.displayName}</span>
                <input className="okey-input" readOnly disabled value={user.displayName} />
              </label>
              <p className="text-sm font-semibold text-[#7a5a2e]">Der Spielername ist festgelegt und kann nicht mehr geändert werden.</p>
            </div>
          ) : (
            <form className="okey-auth-form" onSubmit={submit}>
              <label>
                <span>{de.auth.displayName}</span>
                <input className="okey-input" name="displayName" autoComplete="nickname" maxLength={16} required defaultValue={user.displayName} />
              </label>
              <p className="text-xs font-semibold text-[#7a5a2e]">3–16 Zeichen, nur Buchstaben und Zahlen. Nach dem Speichern ist der Name fest.</p>
              <button className="okey-button" type="submit" disabled={busy}>{busy ? de.auth.working : de.auth.saveProfile}</button>
            </form>
          )}
          <p className="okey-auth-message" role="alert">{error}</p>
          <p className="okey-auth-success" role="status">{message}</p>
          <form className="okey-auth-form okey-account-delete-form" onSubmit={deleteAccount}>
            <h3>Account dauerhaft löschen</h3>
            <p>Dein Profil wird anonymisiert, dein Spielername wird freigegeben und dein Online-Zugriff wird deaktiviert.</p>
            <label>
              <span>Grund</span>
              <input className="okey-input" value={deleteReason} onChange={(event) => setDeleteReason(event.target.value)} placeholder="Optionaler Grund" />
            </label>
            <label>
              <span>Tippe LÖSCHEN zur Bestätigung</span>
              <input className="okey-input" value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} />
            </label>
            <button className="okey-button-secondary" type="submit" disabled={deleting}>
              {deleting ? de.auth.working : 'Account dauerhaft löschen'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
