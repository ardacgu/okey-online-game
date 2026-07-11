import { afterEach, describe, expect, it, vi } from 'vitest';
import { isOnlineBotTimingLoggingEnabled, logOnlineBotTiming } from '@/online/diagnostics/bot-timing-logs';

const originalEnableBotTimingLogs = process.env.ENABLE_BOT_TIMING_LOGS;
const originalPublicEnableBotTimingLogs = process.env.NEXT_PUBLIC_ENABLE_BOT_TIMING_LOGS;

describe('online bot timing logs', () => {
  afterEach(() => {
    process.env.ENABLE_BOT_TIMING_LOGS = originalEnableBotTimingLogs;
    process.env.NEXT_PUBLIC_ENABLE_BOT_TIMING_LOGS = originalPublicEnableBotTimingLogs;
    vi.restoreAllMocks();
  });

  it('stays quiet unless explicitly enabled', () => {
    delete process.env.ENABLE_BOT_TIMING_LOGS;
    delete process.env.NEXT_PUBLIC_ENABLE_BOT_TIMING_LOGS;
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);

    expect(isOnlineBotTimingLoggingEnabled()).toBe(false);
    logOnlineBotTiming('BOT_TIMER_SCHEDULED', { gameId: 'game-1' });

    expect(info).not.toHaveBeenCalled();
  });

  it('logs when ENABLE_BOT_TIMING_LOGS is enabled', () => {
    process.env.ENABLE_BOT_TIMING_LOGS = '1';
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);

    expect(isOnlineBotTimingLoggingEnabled()).toBe(true);
    logOnlineBotTiming('BOT_TIMER_SCHEDULED', { gameId: 'game-1' });

    expect(info).toHaveBeenCalledWith('BOT_TIMER_SCHEDULED', { gameId: 'game-1' });
  });
});
