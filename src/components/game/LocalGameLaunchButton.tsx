'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  isTouchMobileGameViewport,
  LOCAL_MOBILE_GAME_MODE_INTENT,
  requestMobileGameMode,
  type ScreenOrientationTarget,
} from '@/lib/mobile-game-mode';
import { de } from '@/i18n/de';

type LocalGameLaunchButtonProps = {
  variant?: 'primary' | 'bottom';
};

export function LocalGameLaunchButton({ variant = 'primary' }: LocalGameLaunchButtonProps) {
  const router = useRouter();
  const isBottomItem = variant === 'bottom';

  const startLocalGame = useCallback(() => {
    if (isTouchMobileGameViewport()) {
      try {
        window.sessionStorage.setItem(LOCAL_MOBILE_GAME_MODE_INTENT, '1');
      } catch {
        // Private browsing can deny storage; navigation still remains available.
      }

      const orientation = (window.screen as unknown as { orientation?: ScreenOrientationTarget }).orientation;
      void requestMobileGameMode(document.documentElement, orientation);
    }

    if (process.env.NODE_ENV === 'development') {
      console.info('LOCAL_GAME_NAVIGATE', {
        target: '/play/local',
        touchMobile: isTouchMobileGameViewport(),
      });
    }

    router.push('/play/local');
  }, [router]);

  return (
    <div className={isBottomItem ? 'contents' : undefined}>
      {isBottomItem ? (
        <button className="okey-home-bottom-item" type="button" onClick={startLocalGame}>
          <span aria-hidden="true">♟</span>
          <div>
            <strong>{de.home.localInfoTitle}</strong>
            <p>{de.home.localInfoText}</p>
          </div>
        </button>
      ) : (
        <button
          type="button"
          className="okey-button inline-flex items-center justify-center px-5 py-3 text-sm"
          onClick={startLocalGame}
        >
          {de.common.localGameLink}
        </button>
      )}
    </div>
  );
}
