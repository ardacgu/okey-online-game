'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { de } from '@/i18n/de';
import { saveCurrentProfile } from '@/lib/auth/client';
import { useAuth } from './AuthProvider';
import { ProfileInventory } from './ProfileInventory';

export function ProfileForm() {
  const { status, user, refreshProfile } = useAuth();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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
          <form className="okey-auth-form" onSubmit={submit}>
            <label>
              <span>{de.auth.displayName}</span>
              <input className="okey-input" name="displayName" autoComplete="nickname" maxLength={24} required defaultValue={user.displayName} />
            </label>
            <button className="okey-button" type="submit" disabled={busy}>{busy ? de.auth.working : de.auth.saveProfile}</button>
          </form>
          <p className="okey-auth-message" role="alert">{error}</p>
          <p className="okey-auth-success" role="status">{message}</p>
        </section>
      </div>
    </div>
  );
}
