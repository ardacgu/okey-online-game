export type OnlineBotTimingLogDetails = Record<string, unknown>;

export function isOnlineBotTimingLoggingEnabled(): boolean {
  return readBuildEnv('ENABLE_BOT_TIMING_LOGS') === '1' || readBuildEnv('NEXT_PUBLIC_ENABLE_BOT_TIMING_LOGS') === '1';
}

export function logOnlineBotTiming(event: string, details: OnlineBotTimingLogDetails): void {
  if (!isOnlineBotTimingLoggingEnabled()) {
    return;
  }

  console.info(event, details);
}

export function getSafeTimingErrorCode(error: unknown): string | null {
  if (!error || typeof error !== 'object') {
    return null;
  }

  const candidate = error as { code?: unknown; status?: unknown; name?: unknown };

  if (typeof candidate.code === 'string') {
    return candidate.code;
  }

  if (typeof candidate.status === 'number' || typeof candidate.status === 'string') {
    return String(candidate.status);
  }

  if (typeof candidate.name === 'string') {
    return candidate.name;
  }

  return null;
}

function readBuildEnv(name: string): string | undefined {
  try {
    return process.env[name];
  } catch {
    return undefined;
  }
}
