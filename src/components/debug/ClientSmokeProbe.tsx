'use client';

import { useEffect } from 'react';

declare global {
  interface Window {
    __okeyClientHydrated?: boolean;
  }
}

export function ClientSmokeProbe() {
  useEffect(() => {
    window.__okeyClientHydrated = true;

    const status = document.getElementById('okey-client-smoke-status');
    if (status) {
      status.textContent = 'Client component mounted: yes';
    }

    window.dispatchEvent(new CustomEvent('okey-mobile-debug', {
      detail: {
        type: 'status',
        name: 'clientSmoke',
        value: 'yes',
        message: 'Client smoke mounted: yes',
      },
    }));
  }, []);

  return null;
}
