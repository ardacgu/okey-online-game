import { describe, expect, it } from 'vitest';
import {
  hasConfiguredAdminUsers,
  isConfiguredAdminUserId,
  parseConfiguredAdminUserIds,
} from '@/admin/server/admin-auth';

describe('admin auth configuration', () => {
  it('parses ADMIN_USER_IDS as a trimmed comma-separated allow list', () => {
    expect([...parseConfiguredAdminUserIds(' user-a ,USER-B,, user-c ')]).toEqual([
      'user-a',
      'user-b',
      'user-c',
    ]);
  });

  it('requires an explicit configured admin user id', () => {
    expect(hasConfiguredAdminUsers('')).toBe(false);
    expect(hasConfiguredAdminUsers('admin-user')).toBe(true);
    expect(isConfiguredAdminUserId(' ADMIN-USER ', 'admin-user')).toBe(true);
    expect(isConfiguredAdminUserId('player-user', 'admin-user')).toBe(false);
  });
});
