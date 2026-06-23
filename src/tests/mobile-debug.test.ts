import { describe, expect, it } from 'vitest';
import { isDevelopmentDebugEnabled, isMobileDebugEnabled, isMobileEmergencyControlsEnabled } from '@/components/debug/mobile-debug';

describe('mobile debug activation', () => {
  it('requires the explicit query parameter in development', () => {
    expect(isMobileDebugEnabled('1', true)).toBe(true);
    expect(isMobileDebugEnabled(undefined, true)).toBe(false);
    expect(isMobileDebugEnabled('0', true)).toBe(false);
  });

  it('stays disabled in production', () => {
    expect(isMobileDebugEnabled('1', false)).toBe(false);
  });

  it('enables emergency controls only through the explicit development query parameter', () => {
    expect(isMobileEmergencyControlsEnabled('1', true)).toBe(true);
    expect(isMobileEmergencyControlsEnabled(undefined, true)).toBe(false);
    expect(isMobileEmergencyControlsEnabled('1', false)).toBe(false);
  });

  it('enables the temporary development diagnostics without a query parameter', () => {
    expect(isDevelopmentDebugEnabled(true)).toBe(true);
    expect(isDevelopmentDebugEnabled(false)).toBe(false);
  });
});
