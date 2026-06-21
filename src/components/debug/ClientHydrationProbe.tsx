'use client';

import { useEffect } from 'react';

declare global {
  interface Window {
    __okeyClientHydrated?: boolean;
  }
}

export function ClientHydrationProbe() {
  useEffect(() => {
    window.__okeyClientHydrated = true;
    window.dispatchEvent(new CustomEvent('okey-mobile-debug', {
      detail: {
        type: 'status',
        name: 'reactProbe',
        value: 'yes',
        message: 'React probe mounted: yes',
      },
    }));
  }, []);

  return null;
}
