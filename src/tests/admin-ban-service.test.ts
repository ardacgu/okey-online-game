import { describe, expect, it } from 'vitest';
import {
  formatBanMessage,
  validateAdminBanRequest,
  validateAdminUnbanRequest,
} from '@/admin/server/admin-ban-service';

describe('admin ban service validation', () => {
  it('accepts temporary ban requests with a future timestamp', () => {
    expect(
      validateAdminBanRequest({
        targetUserId: ' target-user ',
        isPermanent: false,
        bannedUntil: '2099-01-01T12:00:00.000Z',
        reason: ' Regelverstoß ',
      }),
    ).toEqual({
      targetUserId: 'target-user',
      isPermanent: false,
      bannedUntil: '2099-01-01T12:00:00.000Z',
      reason: 'Regelverstoß',
    });
  });

  it('accepts permanent ban requests without a date', () => {
    expect(
      validateAdminBanRequest({
        targetUserId: 'target-user',
        isPermanent: true,
        reason: 'Schwerer Regelverstoß',
      }),
    ).toEqual({
      targetUserId: 'target-user',
      isPermanent: true,
      bannedUntil: null,
      reason: 'Schwerer Regelverstoß',
    });
  });

  it('rejects invalid or expired ban requests', () => {
    expect(validateAdminBanRequest({ targetUserId: 'target-user', isPermanent: false, reason: 'Test' })).toBeNull();
    expect(validateAdminBanRequest({ targetUserId: 'target-user', isPermanent: false, bannedUntil: '2000-01-01T00:00:00.000Z', reason: 'Test' })).toBeNull();
    expect(validateAdminBanRequest({ targetUserId: 'target-user', isPermanent: true, reason: 'x' })).toBeNull();
  });

  it('accepts unban requests with a required reason', () => {
    expect(validateAdminUnbanRequest({ targetUserId: ' target-user ', reason: ' Einspruch ' })).toEqual({
      targetUserId: 'target-user',
      reason: 'Einspruch',
    });
    expect(validateAdminUnbanRequest({ targetUserId: 'target-user', reason: 'x' })).toBeNull();
  });

  it('formats the clear locked account message', () => {
    expect(formatBanMessage({ state: 'permanent', reason: 'Test' })).toBe('Sie sind dauerhaft gesperrt. Grund: Test');
    expect(formatBanMessage({ state: 'temporary', bannedUntil: '2099-01-01T12:00:00.000Z', reason: 'Test' })).toContain('Sie sind bis zum');
    expect(formatBanMessage({ state: 'temporary', bannedUntil: '2099-01-01T12:00:00.000Z', reason: 'Test' })).toContain('Grund: Test');
  });
});
