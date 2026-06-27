'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { de } from '@/i18n/de';
import { loginWithPassword, registerWithPassword } from '@/lib/auth/client';
import { useAuth } from './AuthProvider';

type AuthMode = 'login' | 'register';

export function AuthForm({ initialMode, nextPath }: Readonly<{ initialMode: AuthMode; nextPath: '/online' }>) {
  const router = useRouter();
  const { authAvailable, status, user, refreshProfile } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');

    try {
      if (mode === 'login') {
        await loginWithPassword(email, password);
        await refreshProfile();
        router.push(nextPath);
        router.refresh();
        return;
      }

      const result = await registerWithPassword(email, password, displayName);

      if (result.needsEmailConfirmation) {
        setMessage(de.auth.confirmEmail);
        setPassword('');
      } else {
        await refreshProfile();
        router.push(nextPath);
        router.refresh();
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : de.auth.genericError);
    } finally {
      setBusy(false);
    }
  }

  function selectMode(nextMode: AuthMode) {
    setMode(nextMode);
    setError('');
    setMessage('');
  }

  if (status === 'authenticated' && user) {
    return (
      <div className="okey-auth-card">
        <p className="okey-eyebrow">{de.auth.account}</p>
        <h1>{de.auth.alreadySignedIn}</h1>
        <p>{user.displayName}</p>
        <Link className="okey-button" href={nextPath}>{de.auth.backOnline}</Link>
      </div>
    );
  }

  return (
    <div className="okey-auth-card">
      <p className="okey-eyebrow">{de.auth.account}</p>
      <h1>{mode === 'login' ? de.auth.loginTitle : de.auth.registerTitle}</h1>
      <div className="okey-auth-tabs" aria-label={de.auth.chooseMode}>
        <button type="button" aria-pressed={mode === 'login'} onClick={() => selectMode('login')}>{de.auth.login}</button>
        <button type="button" aria-pressed={mode === 'register'} onClick={() => selectMode('register')}>{de.auth.register}</button>
      </div>

      {!authAvailable ? <p className="okey-auth-notice" role="status">{de.auth.notConfigured}</p> : null}

      <form className="okey-auth-form" onSubmit={submit}>
        {mode === 'register' ? (
          <label>
            <span>{de.auth.displayName}</span>
            <input className="okey-input" name="displayName" autoComplete="nickname" maxLength={24} required value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
          </label>
        ) : null}
        <label>
          <span>{de.auth.email}</span>
          <input className="okey-input" name="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label>
          <span>{de.auth.password}</span>
          <input className="okey-input" name="password" type="password" minLength={mode === 'register' ? 6 : undefined} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <button className="okey-button" type="submit" disabled={busy || status === 'loading' || !authAvailable}>
          {status === 'loading' ? de.auth.loading : busy ? de.auth.working : mode === 'login' ? de.auth.login : de.auth.register}
        </button>
      </form>
      <p className="okey-auth-message" role="alert">{error}</p>
      <p className="okey-auth-success" role="status">{message}</p>
      <div className="okey-auth-links">
        <Link href="/online?access=guest">{de.auth.playOnlineAsGuest}</Link>
        <Link href={nextPath}>{de.auth.backOnline}</Link>
      </div>
    </div>
  );
}
