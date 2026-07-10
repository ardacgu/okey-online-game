import { describe, expect, it, vi } from 'vitest';
import {
  deleteOwnAccount,
  deleteUserAccountByAdmin,
  validateAccountDeleteRequest,
  validateSelfAccountDeleteRequest,
} from '@/account/server/account-deletion-service';

describe('account deletion service', () => {
  it('validates self-delete confirmation', () => {
    expect(validateSelfAccountDeleteRequest({ confirmation: 'LÖSCHEN', reason: 'Wunsch des Nutzers' })).toEqual({
      confirmation: 'LÖSCHEN',
      reason: 'Wunsch des Nutzers',
    });
    expect(validateSelfAccountDeleteRequest({ confirmation: 'löschen', reason: 'Test' })).toBeNull();
  });

  it('validates admin-delete requests', () => {
    expect(validateAccountDeleteRequest({ targetUserId: ' user-1 ', confirmation: 'LÖSCHEN', reason: 'Regelverstoß' })).toEqual({
      targetUserId: 'user-1',
      confirmation: 'LÖSCHEN',
      reason: 'Regelverstoß',
    });
    expect(validateAccountDeleteRequest({ targetUserId: 'user-1', confirmation: 'LÖSCHEN', reason: 'x' })).toBeNull();
  });

  it('anonymizes a self-deleted account and writes an audit log', async () => {
    const client = createAccountDeletionClient();

    await expect(deleteOwnAccount('target-user', { confirmation: 'LÖSCHEN', reason: 'Nutzerwunsch' }, client)).resolves.toEqual({
      ok: true,
      targetUserId: 'target-user',
    });
    expect(client.profile).toMatchObject({
      display_name_normalized: null,
      display_name_locked: false,
      account_deletion_reason: 'Nutzerwunsch',
    });
    expect(client.walletUpdate).toHaveBeenCalledWith({ coin_balance: 0, updated_at: expect.any(String) });
    expect(client.auditInsert).toHaveBeenCalledWith({
      admin_user_id: null,
      target_user_id: 'target-user',
      action: 'self_delete',
      reason: 'Nutzerwunsch',
    });
  });

  it('lets admins delete other users but not themselves', async () => {
    await expect(deleteUserAccountByAdmin('admin-user', {
      targetUserId: 'target-user',
      confirmation: 'LÖSCHEN',
      reason: 'Regelverstoß',
    }, createAccountDeletionClient())).resolves.toEqual({
      ok: true,
      targetUserId: 'target-user',
    });

    await expect(deleteUserAccountByAdmin('admin-user', {
      targetUserId: 'admin-user',
      confirmation: 'LÖSCHEN',
      reason: 'Selbsttest',
    }, createAccountDeletionClient())).resolves.toEqual({
      ok: false,
      error: 'SELF_DELETE_NOT_ALLOWED',
    });
  });
});

function createAccountDeletionClient() {
  const profile = {
    user_id: 'target-user',
    display_name: 'Arda',
    account_deleted_at: null,
    display_name_normalized: 'arda',
    display_name_locked: true,
  };
  const walletUpdate = vi.fn((patch: unknown) => ({
    eq: vi.fn(async () => ({ error: null, patch })),
  }));
  const auditInsert = vi.fn(async () => ({ error: null }));
  const profileUpdate = vi.fn((patch: Record<string, unknown>) => ({
    eq: vi.fn(async () => {
      Object.assign(profile, patch);
      return { error: null };
    }),
  }));

  return {
    profile,
    walletUpdate,
    auditInsert,
    from(table: string) {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: vi.fn(async () => ({ data: profile, error: null })),
            }),
          }),
          update: profileUpdate,
        };
      }

      if (table === 'shop_wallets') {
        return { update: walletUpdate };
      }

      if (table === 'account_deletion_audit') {
        return { insert: auditInsert };
      }

      throw new Error(`Unexpected table ${table}`);
    },
  };
}
