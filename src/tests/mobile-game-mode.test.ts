import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { MobileGameModePrompt } from '@/components/game/MobileGameModePrompt';
import { requestMobileGameMode, setTileDragging } from '@/lib/mobile-game-mode';

describe('mobile game mode', () => {
  it('does not render a mobile control during server rendering', () => {
    expect(renderToStaticMarkup(createElement(MobileGameModePrompt, { gameRootRef: { current: null } }))).toBe('');
  });

  it('attempts fullscreen and landscape defensively', async () => {
    const requestFullscreen = vi.fn(async () => {
      throw new Error('Fullscreen unavailable');
    });
    const lock = vi.fn(async () => {
      throw new Error('Orientation unavailable');
    });

    await expect(requestMobileGameMode({ requestFullscreen }, { lock })).resolves.toBeUndefined();
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
    expect(lock).toHaveBeenCalledWith('landscape');
  });

  it('adds and removes the drag class only on supplied game targets', () => {
    const add = vi.fn();
    const remove = vi.fn();
    const target = { classList: { add, remove } } as unknown as HTMLElement;

    setTileDragging(true, target);
    setTileDragging(false, target);

    expect(add).toHaveBeenCalledWith('is-dragging-tile');
    expect(remove).toHaveBeenCalledWith('is-dragging-tile');
  });

  it('does not require fullscreen or orientation support', async () => {
    await expect(requestMobileGameMode(null, null)).resolves.toBeUndefined();
  });
});
