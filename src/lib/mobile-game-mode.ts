export type FullscreenTarget = Readonly<{
  requestFullscreen?: () => Promise<unknown> | unknown;
}>;

export type ScreenOrientationTarget = Readonly<{
  lock?: (orientation: 'landscape') => Promise<unknown> | unknown;
}>;

export async function requestMobileGameMode(
  fullscreenTarget: FullscreenTarget | null,
  orientation: ScreenOrientationTarget | null | undefined,
): Promise<void> {
  const attempts: Promise<unknown>[] = [];

  if (fullscreenTarget?.requestFullscreen) {
    attempts.push(Promise.resolve(fullscreenTarget.requestFullscreen()));
  }

  if (orientation?.lock) {
    attempts.push(Promise.resolve(orientation.lock('landscape')));
  }

  await Promise.allSettled(attempts);
}

export function setTileDragging(active: boolean, ...targets: Array<{ classList: Pick<DOMTokenList, 'add' | 'remove'> } | null | undefined>): void {
  for (const target of targets) {
    if (!target) {
      continue;
    }

    if (active) {
      target.classList.add('is-dragging-tile');
    } else {
      target.classList.remove('is-dragging-tile');
    }
  }
}
