'use client';

import type { User } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { canCreateBrowserSupabaseClient, getBrowserSupabaseClient } from '@/lib/supabase/browser';
import { getMetadataDisplayName, logoutCurrentUser, readCurrentProfile } from '@/lib/auth/client';

export type AuthUser = Readonly<{
  id: string;
  email: string;
  displayName: string;
  displayNameLocked: boolean;
}>;

type AuthContextValue = Readonly<{
  status: 'loading' | 'guest' | 'authenticated';
  user: AuthUser | null;
  authAvailable: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}>;

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: Readonly<{ children: ReactNode }>) {
  const authAvailable = canCreateBrowserSupabaseClient();
  const [status, setStatus] = useState<AuthContextValue['status']>(authAvailable ? 'loading' : 'guest');
  const [user, setUser] = useState<AuthUser | null>(null);
  const authRevisionRef = useRef(0);

  const applyUser = useCallback(async (sessionUser: User | null) => {
    const authRevision = ++authRevisionRef.current;

    if (!sessionUser || sessionUser.is_anonymous) {
      setUser(null);
      setStatus('guest');
      return;
    }

    const fallbackDisplayName = getMetadataDisplayName(sessionUser);
    setUser({ id: sessionUser.id, email: sessionUser.email ?? '', displayName: fallbackDisplayName, displayNameLocked: false });
    setStatus('authenticated');

    try {
      const profile = await readCurrentProfile();

      if (profile && authRevision === authRevisionRef.current) {
        setUser({
          id: sessionUser.id,
          email: sessionUser.email ?? '',
          displayName: profile.displayName,
          displayNameLocked: profile.displayNameLocked === true,
        });
      }
    } catch (error) {
      console.warn('Auth profile read failed', error);
    }
  }, []);

  useEffect(() => {
    if (!authAvailable) {
      return;
    }

    const supabase = getBrowserSupabaseClient();
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (active) {
        void applyUser(data.session?.user ?? null);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        void applyUser(session?.user ?? null);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [applyUser, authAvailable]);

  const signOut = useCallback(async () => {
    if (!authAvailable) {
      return;
    }

    await logoutCurrentUser();
    setUser(null);
    setStatus('guest');
  }, [authAvailable]);

  const refreshProfile = useCallback(async () => {
    if (!authAvailable) {
      return;
    }

    const { data } = await getBrowserSupabaseClient().auth.getSession();
    await applyUser(data.session?.user ?? null);
  }, [applyUser, authAvailable]);

  const value = useMemo(() => ({ status, user, authAvailable, signOut, refreshProfile }), [authAvailable, refreshProfile, signOut, status, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }

  return context;
}
