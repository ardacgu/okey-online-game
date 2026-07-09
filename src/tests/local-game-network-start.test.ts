import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const localGameSource = readFileSync('src/components/game/LocalGame.tsx', 'utf8');
const localLaunchSource = readFileSync('src/components/game/LocalGameLaunchButton.tsx', 'utf8');
const globalCssSource = readFileSync('src/app/globals.css', 'utf8');
const mobileDebugSource = readFileSync('src/components/debug/MobileDebugBootstrap.tsx', 'utf8');

describe('local game network start flow', () => {
  it('logs the mobile local game start path and home navigation target', () => {
    expect(localGameSource).toContain('LOCAL_GAME_START_CLICKED');
    expect(localGameSource).toContain('LOCAL_GAME_STATE_CREATED');
    expect(localGameSource).toContain('LOCAL_GAME_REDIRECT_HOME');
    expect(localGameSource).not.toContain('localStartNavigationGuardUntilRef');
  });

  it('does not prefetch the home route from the local game back links', () => {
    expect(localGameSource).toContain('prefetch={false}');
  });

  it('uses a mobile start layout without the table preview or topbar home hitbox', () => {
    expect(globalCssSource).toContain('.okey-game-screen:has(.okey-local-start-panel) .okey-game-table-wrap');
    expect(globalCssSource).toContain('.okey-game-screen:has(.okey-local-start-panel) .okey-local-header-actions');
    expect(globalCssSource).toContain('display: none;');
  });

  it('exposes visible mobile input target diagnostics when debugMobile is enabled', () => {
    expect(mobileDebugSource).toContain('lastPointerTarget');
    expect(mobileDebugSource).toContain('lastClickTarget');
    expect(mobileDebugSource).toContain('lastClickedHref');
    expect(mobileDebugSource).toContain('Viewport:');
  });

  it('keeps the home page launch navigation explicit', () => {
    expect(localLaunchSource).toContain('LOCAL_GAME_NAVIGATE');
    expect(localLaunchSource).toContain("router.push('/play/local')");
  });
});
