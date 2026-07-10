import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { Database } from '@/types/supabase';

export type AccountDeleteRequest = Readonly<{
  targetUserId: string;
  reason: string;
  confirmation: string;
}>;

export type AccountDeleteResult = Readonly<
  | { ok: true; targetUserId: string }
  | {
      ok: false;
      error:
        | 'INVALID_REQUEST'
        | 'USER_NOT_FOUND'
        | 'SELF_DELETE_NOT_ALLOWED'
        | 'ACCOUNT_DELETE_FAILED';
    }
>;

const deleteConfirmation = 'LÖSCHEN';
const maxReasonLength = 240;

type AccountDeletionClient = {
  from(table: string): {
    select?: (columns: string) => {
      eq: (column: string, value: string) => {
        maybeSingle: () => Promise<{ data: ProfileRow | null; error: unknown }>;
      };
    };
    update?: (patch: Record<string, unknown>) => {
      eq: (column: string, value: string) => Promise<{ error: unknown }>;
    };
    insert?: (row: Record<string, unknown>) => Promise<{ error: unknown }>;
  };
};
type ProfileRow = Pick<
  Database['public']['Tables']['profiles']['Row'],
  'user_id' | 'display_name' | 'account_deleted_at'
>;

export function validateAccountDeleteRequest(body: unknown): AccountDeleteRequest | null {
  if (!isRecord(body)) {
    return null;
  }

  const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  const confirmation = typeof body.confirmation === 'string' ? body.confirmation.trim() : '';

  if (!targetUserId || !isValidReason(reason) || confirmation !== deleteConfirmation) {
    return null;
  }

  return { targetUserId, reason, confirmation };
}

export function validateSelfAccountDeleteRequest(body: unknown): Pick<AccountDeleteRequest, 'reason' | 'confirmation'> | null {
  if (!isRecord(body)) {
    return null;
  }

  const reason = typeof body.reason === 'string' ? body.reason.trim() : 'Account durch Nutzer gelöscht';
  const confirmation = typeof body.confirmation === 'string' ? body.confirmation.trim() : '';

  if (!isValidReason(reason) || confirmation !== deleteConfirmation) {
    return null;
  }

  return { reason, confirmation };
}

export async function deleteOwnAccount(
  userId: string,
  request: Pick<AccountDeleteRequest, 'reason' | 'confirmation'>,
  client = createDefaultAccountDeletionClient(),
): Promise<AccountDeleteResult> {
  if (request.confirmation !== deleteConfirmation || !isValidReason(request.reason)) {
    return { ok: false, error: 'INVALID_REQUEST' };
  }

  return anonymizeAccount({
    targetUserId: userId,
    reason: request.reason,
    action: 'self_delete',
    adminUserId: null,
    client,
  });
}

export async function deleteUserAccountByAdmin(
  adminUserId: string,
  request: AccountDeleteRequest,
  client = createDefaultAccountDeletionClient(),
): Promise<AccountDeleteResult> {
  if (adminUserId.trim() === request.targetUserId.trim()) {
    return { ok: false, error: 'SELF_DELETE_NOT_ALLOWED' };
  }

  if (request.confirmation !== deleteConfirmation || !isValidReason(request.reason)) {
    return { ok: false, error: 'INVALID_REQUEST' };
  }

  return anonymizeAccount({
    targetUserId: request.targetUserId,
    reason: request.reason,
    action: 'delete',
    adminUserId,
    client,
  });
}

async function anonymizeAccount({
  targetUserId,
  reason,
  action,
  adminUserId,
  client,
}: Readonly<{
  targetUserId: string;
  reason: string;
  action: 'self_delete' | 'delete';
  adminUserId: string | null;
  client: AccountDeletionClient;
}>): Promise<AccountDeleteResult> {
  const profileTable = client.from('profiles');
  const profileResult = await profileTable.select?.('user_id, display_name, account_deleted_at')
    .eq('user_id', targetUserId)
    .maybeSingle();

  if (!profileResult) {
    return { ok: false, error: 'ACCOUNT_DELETE_FAILED' };
  }

  if (profileResult.error) {
    return { ok: false, error: 'ACCOUNT_DELETE_FAILED' };
  }

  const profile = parseProfileRow(profileResult.data);

  if (!profile) {
    return { ok: false, error: 'USER_NOT_FOUND' };
  }

  const deletedAt = new Date().toISOString();
  const anonymizedName = `Deleted${targetUserId.replaceAll('-', '').slice(0, 10)}`;
  const updateResult = await profileTable.update?.({
      display_name: anonymizedName,
      display_name_normalized: null,
      display_name_locked: false,
      account_deleted_at: profile.account_deleted_at ?? deletedAt,
      account_deleted_by: adminUserId,
      account_deletion_reason: reason,
      updated_at: deletedAt,
    })
    .eq('user_id', targetUserId);

  if (!updateResult) {
    return { ok: false, error: 'ACCOUNT_DELETE_FAILED' };
  }

  if (updateResult.error) {
    return { ok: false, error: 'ACCOUNT_DELETE_FAILED' };
  }

  const walletResult = await client.from('shop_wallets').update?.({ coin_balance: 0, updated_at: deletedAt })
    .eq('user_id', targetUserId);

  if (!walletResult) {
    return { ok: false, error: 'ACCOUNT_DELETE_FAILED' };
  }

  if (walletResult.error) {
    return { ok: false, error: 'ACCOUNT_DELETE_FAILED' };
  }

  const auditResult = await client.from('account_deletion_audit').insert?.({
    admin_user_id: adminUserId,
    target_user_id: targetUserId,
    action,
    reason,
  });

  if (!auditResult) {
    return { ok: false, error: 'ACCOUNT_DELETE_FAILED' };
  }

  if (auditResult.error) {
    return { ok: false, error: 'ACCOUNT_DELETE_FAILED' };
  }

  return { ok: true, targetUserId };
}

function parseProfileRow(row: ProfileRow | null): ProfileRow | null {
  return row && typeof row.user_id === 'string' ? row : null;
}

function createDefaultAccountDeletionClient(): AccountDeletionClient {
  return createSupabaseAdminClient() as unknown as AccountDeletionClient;
}

function isValidReason(reason: string): boolean {
  return reason.length >= 3 && reason.length <= maxReasonLength;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
