import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { Database } from '@/types/supabase';
import { getUserBanStatusMap, type AdminUserBanStatus } from './admin-ban-service';

export type AdminUserSummary = Readonly<{
  userId: string;
  displayName: string;
  coinBalance: number;
  banStatus: AdminUserBanStatus;
}>;

export type AdminCoinAuditEntry = Readonly<{
  id: string;
  adminUserId: string;
  targetUserId: string;
  amountDelta: number;
  balanceBefore: number;
  balanceAfter: number;
  reason: string;
  createdAt: string;
}>;

export type AdminCoinAdjustmentSuccess = AdminCoinAuditEntry &
  Readonly<{
    ok: true;
  }>;

export type AdminCoinAdjustmentFailure = Readonly<{
  ok: false;
  error:
    | 'INVALID_REQUEST'
    | 'ADMIN_NOT_FOUND'
    | 'USER_NOT_FOUND'
    | 'NEGATIVE_BALANCE'
    | 'ADMIN_COIN_ADJUSTMENT_FAILED';
  coinBalance?: number;
}>;

export type AdminCoinAdjustmentResult = AdminCoinAdjustmentSuccess | AdminCoinAdjustmentFailure;

export type AdminCoinAdjustmentRequest = Readonly<{
  targetUserId: string;
  amountDelta: number;
  reason: string;
}>;

const maxReasonLength = 240;
const maxAdjustmentAmount = 1_000_000;

type SupabaseAdminClient = ReturnType<typeof createSupabaseAdminClient>;
type ProfileRow = Pick<Database['public']['Tables']['profiles']['Row'], 'user_id' | 'display_name' | 'account_deleted_at'>;
type WalletRow = Pick<Database['public']['Tables']['shop_wallets']['Row'], 'user_id' | 'coin_balance'>;
type AuditRow = Database['public']['Tables']['admin_coin_adjustments']['Row'];

export function validateAdminCoinAdjustmentRequest(body: unknown): AdminCoinAdjustmentRequest | null {
  if (!isRecord(body)) {
    return null;
  }

  const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
  const amountDelta = typeof body.amountDelta === 'number' ? body.amountDelta : Number.NaN;
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

  if (
    !targetUserId ||
    !Number.isInteger(amountDelta) ||
    amountDelta === 0 ||
    Math.abs(amountDelta) > maxAdjustmentAmount ||
    reason.length < 3 ||
    reason.length > maxReasonLength
  ) {
    return null;
  }

  return { targetUserId, amountDelta, reason };
}

export async function searchAdminUsers(query: string, client = createSupabaseAdminClient()): Promise<AdminUserSummary[]> {
  const trimmedQuery = query.trim();
  let profileQuery = client
    .from('profiles')
    .select('user_id, display_name, account_deleted_at')
    .is('account_deleted_at', null)
    .order('display_name', { ascending: true })
    .limit(20);

  if (trimmedQuery) {
    profileQuery = isUuid(trimmedQuery)
      ? profileQuery.eq('user_id', trimmedQuery)
      : profileQuery.ilike('display_name', `%${escapeLikePattern(trimmedQuery)}%`);
  }

  const { data, error } = await profileQuery;

  if (error) {
    throw new Error('Admin user search failed.');
  }

  return attachWalletBalances(parseProfileRows(data), client);
}

export async function listAdminCoinAudit(
  targetUserId: string,
  client = createSupabaseAdminClient(),
): Promise<AdminCoinAuditEntry[]> {
  const userId = targetUserId.trim();

  if (!userId) {
    return [];
  }

  const { data, error } = await client
    .from('admin_coin_adjustments')
    .select('id, admin_user_id, target_user_id, amount_delta, balance_before, balance_after, reason, created_at')
    .eq('target_user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    throw new Error('Admin coin audit read failed.');
  }

  return parseAuditRows(data).map(mapAuditRow);
}

export async function adjustAdminCoins(
  adminUserId: string,
  request: AdminCoinAdjustmentRequest,
  client = createSupabaseAdminClient(),
): Promise<AdminCoinAdjustmentResult> {
  const { data, error } = await client.rpc('admin_adjust_shop_coins', {
    p_admin_user_id: adminUserId,
    p_target_user_id: request.targetUserId,
    p_amount_delta: request.amountDelta,
    p_reason: request.reason,
  });

  if (error) {
    return { ok: false, error: 'ADMIN_COIN_ADJUSTMENT_FAILED' };
  }

  return parseAdjustmentRpcResult(data);
}

function parseAdjustmentRpcResult(value: unknown): AdminCoinAdjustmentResult {
  if (!isRecord(value)) {
    return { ok: false, error: 'ADMIN_COIN_ADJUSTMENT_FAILED' };
  }

  if (value.ok === false) {
    const error = typeof value.error === 'string' ? value.error : 'ADMIN_COIN_ADJUSTMENT_FAILED';

    if (isAdminCoinAdjustmentError(error)) {
      return {
        ok: false,
        error,
        ...(isNonNegativeInteger(value.coinBalance) ? { coinBalance: value.coinBalance } : {}),
      };
    }

    return { ok: false, error: 'ADMIN_COIN_ADJUSTMENT_FAILED' };
  }

  if (
    value.ok === true &&
    typeof value.adjustmentId === 'string' &&
    typeof value.adminUserId === 'string' &&
    typeof value.targetUserId === 'string' &&
    isInteger(value.amountDelta) &&
    isNonNegativeInteger(value.balanceBefore) &&
    isNonNegativeInteger(value.balanceAfter) &&
    typeof value.reason === 'string' &&
    typeof value.createdAt === 'string'
  ) {
    return {
      ok: true,
      id: value.adjustmentId,
      adminUserId: value.adminUserId,
      targetUserId: value.targetUserId,
      amountDelta: value.amountDelta,
      balanceBefore: value.balanceBefore,
      balanceAfter: value.balanceAfter,
      reason: value.reason,
      createdAt: value.createdAt,
    };
  }

  return { ok: false, error: 'ADMIN_COIN_ADJUSTMENT_FAILED' };
}

async function attachWalletBalances(
  profiles: readonly ProfileRow[],
  client: SupabaseAdminClient,
): Promise<AdminUserSummary[]> {
  if (profiles.length === 0) {
    return [];
  }

  const userIds = profiles.map((profile) => profile.user_id);
  const { data, error } = await client
    .from('shop_wallets')
    .select('user_id, coin_balance')
    .in('user_id', userIds);

  if (error) {
    throw new Error('Admin wallet read failed.');
  }

  const balances = new Map(parseWalletRows(data).map((wallet) => [wallet.user_id, wallet.coin_balance]));
  const banStatuses = await getUserBanStatusMap(userIds, client);

  return profiles.map((profile) => ({
    userId: profile.user_id,
    displayName: profile.display_name,
    coinBalance: Math.max(0, balances.get(profile.user_id) ?? 0),
    banStatus: banStatuses.get(profile.user_id) ?? { state: 'active' },
  }));
}

function parseProfileRows(rows: ProfileRow[] | null): ProfileRow[] {
  return (rows ?? []).filter((row) => typeof row.user_id === 'string' && typeof row.display_name === 'string');
}

function parseWalletRows(rows: WalletRow[] | null): WalletRow[] {
  return (rows ?? []).filter((row) => typeof row.user_id === 'string' && isNonNegativeInteger(row.coin_balance));
}

function parseAuditRows(rows: AuditRow[] | null): AuditRow[] {
  return (rows ?? []).filter((row) => typeof row.id === 'string' && typeof row.target_user_id === 'string');
}

function mapAuditRow(row: AuditRow): AdminCoinAuditEntry {
  return {
    id: row.id,
    adminUserId: row.admin_user_id,
    targetUserId: row.target_user_id,
    amountDelta: row.amount_delta,
    balanceBefore: row.balance_before,
    balanceAfter: row.balance_after,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

function isAdminCoinAdjustmentError(error: string): error is AdminCoinAdjustmentFailure['error'] {
  return (
    error === 'INVALID_REQUEST' ||
    error === 'ADMIN_NOT_FOUND' ||
    error === 'USER_NOT_FOUND' ||
    error === 'NEGATIVE_BALANCE' ||
    error === 'ADMIN_COIN_ADJUSTMENT_FAILED'
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function escapeLikePattern(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}
