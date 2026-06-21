'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { requestMobileGameMode, type ScreenOrientationTarget } from '@/lib/mobile-game-mode';

type MobileGameModePromptProps = Readonly<{
  gameRootRef: RefObject<HTMLElement | null>;
  onModeChange?: (active: boolean) => void;
  autoStart?: boolean;
}>;

export function MobileGameModePrompt({ gameRootRef, onModeChange, autoStart = false }: MobileGameModePromptProps) {
  const [isTouchMobile, setIsTouchMobile] = useState(false);
  const [isLandscape, setIsLandscape] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const scrollPositionRef = useRef<{ x: number; y: number } | null>(null);
  const isModeActiveRef = useRef(false);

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
      document.documentElement.classList.remove('is-mobile-game-mode');
      document.body.classList.remove('is-mobile-game-mode');
      gameRoot?.classList.remove('is-mobile-game-mode');
      onModeChange?.(false);

      if (isModeActiveRef.current && scrollPositionRef.current) {
        window.scrollTo(scrollPositionRef.current.x, scrollPositionRef.current.y);
      }
    };
  }, [gameRootRef, onModeChange]);

  useEffect(() => {
    onModeChange?.(isActive && isTouchMobile && isLandscape);
  }, [isActive, isLandscape, isTouchMobile, onModeChange]);

  const startGameMode = useCallback(() => {
    const root = gameRootRef.current;

    if (!isModeActiveRef.current) {
      scrollPositionRef.current = { x: window.scrollX, y: window.scrollY };
      isModeActiveRef.current = true;
    }

    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    root?.scrollTo(0, 0);
    document.documentElement.classList.add('is-mobile-game-mode');
    document.body.classList.add('is-mobile-game-mode');
    root?.classList.add('is-mobile-game-mode');
    setIsActive(true);
    const orientation = (window.screen as unknown as { orientation?: ScreenOrientationTarget }).orientation;
    void requestMobileGameMode(root, orientation);
  }, [gameRootRef]);

  useEffect(() => {
    if (autoStart && isTouchMobile && !isModeActiveRef.current) {
      startGameMode();
    }
  }, [autoStart, isTouchMobile, startGameMode]);

  if (!isTouchMobile) {
    return null;
  }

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
