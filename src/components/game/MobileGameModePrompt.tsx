'use client';

import { useEffect, useState, type RefObject } from 'react';
import { requestMobileGameMode, type ScreenOrientationTarget } from '@/lib/mobile-game-mode';

type MobileGameModePromptProps = Readonly<{
  gameRootRef: RefObject<HTMLElement | null>;
}>;

export function MobileGameModePrompt({ gameRootRef }: MobileGameModePromptProps) {
  const [isTouchMobile, setIsTouchMobile] = useState(false);
  const [isLandscape, setIsLandscape] = useState(false);
  const [isActive, setIsActive] = useState(false);

  useEffect(() => {
    const gameRoot = gameRootRef.current;
    const touchQuery = window.matchMedia('(pointer: coarse) and (max-width: 900px)');
    const landscapeQuery = window.matchMedia('(orientation: landscape)');
    const update = () => {
      setIsTouchMobile(touchQuery.matches);
      setIsLandscape(landscapeQuery.matches);
    };

    update();
    touchQuery.addEventListener('change', update);
    landscapeQuery.addEventListener('change', update);
    document.addEventListener('fullscreenchange', update);

    return () => {
      touchQuery.removeEventListener('change', update);
      landscapeQuery.removeEventListener('change', update);
      document.removeEventListener('fullscreenchange', update);
      document.body.classList.remove('is-mobile-game-mode');
      gameRoot?.classList.remove('is-mobile-game-mode');
    };
  }, [gameRootRef]);

  if (!isTouchMobile) {
    return null;
  }

  const startGameMode = () => {
    const root = gameRootRef.current;
    document.body.classList.add('is-mobile-game-mode');
    root?.classList.add('is-mobile-game-mode');
    setIsActive(true);
    const orientation = (window.screen as unknown as { orientation?: ScreenOrientationTarget }).orientation;
    void requestMobileGameMode(root, orientation);
  };

  if (isActive && isLandscape) {
    return null;
  }

  return (
    <aside className="okey-mobile-game-mode-prompt" aria-live="polite">
      <strong>{isLandscape ? 'Vollbild starten' : 'Handy bitte quer halten'}</strong>
      <span>{isLandscape ? 'Spielmodus fuellt den Bildschirm.' : 'Bitte Handy drehen, damit Tisch und Rack sichtbar bleiben.'}</span>
      <button type="button" onClick={startGameMode}>Spielmodus starten</button>
    </aside>
  );
}
