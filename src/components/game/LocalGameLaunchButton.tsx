'use client';

import { useRouter } from 'next/navigation';
import {
  isTouchMobileGameViewport,
  LOCAL_MOBILE_GAME_MODE_INTENT,
  requestMobileGameMode,
  type ScreenOrientationTarget,
} from '@/lib/mobile-game-mode';
import { de } from '@/i18n/de';

export function LocalGameLaunchButton() {
  const router = useRouter();

  const startLocalGame = () => {
    if (isTouchMobileGameViewport()) {
      try {
        window.sessionStorage.setItem(LOCAL_MOBILE_GAME_MODE_INTENT, '1');
      } catch {
        // Private browsing can deny storage; navigation still remains available.
      }

      const orientation = (window.screen as unknown as { orientation?: ScreenOrientationTarget }).orientation;
      void requestMobileGameMode(document.documentElement, orientation);
    }

    router.push('/play/local');
  };

  return (
    <button type="button" className="okey-button inline-flex items-center justify-center px-5 py-3 text-sm" onClick={startLocalGame}>
      {de.common.localGameLink}
    </button>
  );
}
