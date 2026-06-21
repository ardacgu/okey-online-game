'use client';

import { useCallback, useEffect } from 'react';
import { isMobileDebugEnabled } from './mobile-debug';

type MobileDebugState = {
  entries: string[];
  listeners: Array<(entries: string[]) => void>;
  record: (message: string) => void;
  setHydrated: () => void;
  setStatus: (name: string, value: string) => void;
};

declare global {
  interface Window {
    __okeyMobileDebug?: MobileDebugState;
  }
}

export function useMobileDebug() {
  useEffect(() => {
    if (!isCurrentPageMobileDebugEnabled()) {
      return;
    }

    const debug = getMobileDebugState();
    debug.setHydrated();
    debug.record('React hydrated: yes');
  }, []);

  const record = useCallback((message: string) => {
    if (isCurrentPageMobileDebugEnabled()) {
      getMobileDebugState().record(message);
    }
  }, []);

  const markMounted = useCallback((name: 'onlineLobby' | 'localGame' | 'onlineGame', message: string) => {
    if (isCurrentPageMobileDebugEnabled()) {
      window.dispatchEvent(new CustomEvent('okey-mobile-debug', {
        detail: { type: 'status', name, value: 'yes', message },
      }));
    }
  }, []);

  return {
    record,
    markMounted,
  };
}

function isCurrentPageMobileDebugEnabled(): boolean {
  return typeof window !== 'undefined' && isMobileDebugEnabled(new URLSearchParams(window.location.search).get('debugMobile') ?? undefined, process.env.NODE_ENV !== 'production');
}

function getMobileDebugState(): MobileDebugState {
  if (window.__okeyMobileDebug) {
    return window.__okeyMobileDebug;
  }

  const state: MobileDebugState = {
    entries: [],
    listeners: [],
    record(message) {
      state.entries.push(message);
      state.entries.splice(0, Math.max(0, state.entries.length - 16));
      state.listeners.forEach((listener) => listener(state.entries.slice()));
    },
    setHydrated() {},
    setStatus() {},
  };

  window.__okeyMobileDebug = state;

  return state;
}
