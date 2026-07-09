import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { Database } from '@/types/supabase';

export type AdminUserBanStatus = Readonly<
  | { state: 'active' }
  | { state: 'temporary'; bannedUntil: string; reason: string }
  | { state: 'permanent'; reason: string }
>;

export type AdminUserBanAuditEntry = Readonly<{
  id: string;
  adminUserId: string;
  targetUserId: string;
  action: 'ban' | 'unban';
  bannedUntil: string | null;
  reason: string;
  createdAt: string;
}>;

export type AdminBanRequest = Readonly<{
  targetUserId: string;
  reason: string;
  isPermanent: boolean;
  bannedUntil: string | null;
}>;

export type AdminUnbanRequest = Readonly<{
  targetUserId: string;
  reason: string;
}>;

export type AdminBanFailureCode =
  | 'INVALID_REQUEST'
  | 'ADMIN_NOT_FOUND'
  | 'USER_NOT_FOUND'
  | 'SELF_BAN_NOT_ALLOWED'
  | 'BAN_FAILED'
  | 'UNBAN_FAILED';

export type AdminBanResult = Readonly<
  | {
      ok: true;
      targetUserId: string;
      status: AdminUserBanStatus;
    }
  | {
      ok: false;
      error: AdminBanFailureCode;
    }
>;

const maxReasonLength = 240;

type BanRow = Database['public']['Tables']['admin_user_bans']['Row'];
type BanAuditRow = Database['public']['Tables']['admin_user_ban_audit']['Row'];

export function validateAdminBanRequest(body: unknown): AdminBanRequest | null {
  if (!isRecord(body)) {
    return null;
  }

  const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  const isPermanent = body.isPermanent === true;
  const bannedUntil = typeof body.bannedUntil === 'string' ? body.bannedUntil.trim() : null;

  if (!targetUserId || !isValidReason(reason)) {
    return null;
  }

  if (isPermanent) {
    return { targetUserId, reason, isPermanent: true, bannedUntil: null };
  }

  if (!bannedUntil || Number.isNaN(Date.parse(bannedUntil)) || Date.parse(bannedUntil) <= Date.now()) {
    return null;
  }

  return { targetUserId, reason, isPermanent: false, bannedUntil: new Date(bannedUntil).toISOString() };
}

export function validateAdminUnbanRequest(body: unknown): AdminUnbanRequest | null {
  if (!isRecord(body)) {
    return null;
  }

  const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId.trim() : '';
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

  return targetUserId && isValidReason(reason) ? { targetUserId, reason } : null;
}

export async function getUserBanStatus(
  userId: string,
  client = createSupabaseAdminClient(),
): Promise<AdminUserBanStatus> {
  const statuses = await getUserBanStatusMap([userId], client);

  return statuses.get(userId) ?? { state: 'active' };
}

export async function getUserBanStatusMap(
  userIds: readonly string[],
  client = createSupabaseAdminClient(),
): Promise<ReadonlyMap<string, AdminUserBanStatus>> {
  const normalizedUserIds = [...new Set(userIds.map((userId) => userId.trim()).filter(Boolean))];

  if (normalizedUserIds.length === 0) {
    return new Map();
  }

  const { data, error } = await client
    .from('admin_user_bans')
    .select('id, target_user_id, admin_user_id, reason, banned_until, is_permanent, revoked_at, revoked_by, created_at')
    .in('target_user_id', normalizedUserIds)
    .is('revoked_at', null)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error('Admin ban status read failed.');
  }

  const now = Date.now();
  const statuses = new Map<string, AdminUserBanStatus>();

  for (const row of parseBanRows(data)) {
    if (statuses.has(row.target_user_id)) {
      continue;
    }

    const status = mapActiveBanRow(row, now);

    if (status.state !== 'active') {
      statuses.set(row.target_user_id, status);
    }
  }

  return statuses;
}

export async function listAdminUserBanAudit(
  targetUserId: string,
  client = createSupabaseAdminClient(),
): Promise<AdminUserBanAuditEntry[]> {
  const userId = targetUserId.trim();

  if (!userId) {
    return [];
  }

  const { data, error } = await client
    .from('admin_user_ban_audit')
    .select('id, admin_user_id, target_user_id, action, banned_until, reason, created_at')
    .eq('target_user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    throw new Error('Admin ban audit read failed.');
  }

  return parseBanAuditRows(data).map(mapBanAuditRow);
}

export async function banAdminUser(
  adminUserId: string,
  request: AdminBanRequest,
  client = createSupabaseAdminClient(),
): Promise<AdminBanResult> {
  if (adminUserId.trim() === request.targetUserId.trim()) {
    return { ok: false, error: 'SELF_BAN_NOT_ALLOWED' };
  }

  const { data, error } = await client.rpc('admin_ban_user', {
    p_admin_user_id: adminUserId,
    p_target_user_id: request.targetUserId,
    p_banned_until: request.bannedUntil,
    p_is_permanent: request.isPermanent,
    p_reason: request.reason,
  });

  if (error) {
    return { ok: false, error: 'BAN_FAILED' };
  }

  const result = parseBanRpcResult(data);

  if (!result.ok) {
    return result;
  }

  return {
    ok: true,
    targetUserId: result.targetUserId,
    status: result.isPermanent
      ? { state: 'permanent', reason: result.reason }
      : { state: 'temporary', bannedUntil: result.bannedUntil ?? '', reason: result.reason },
  };
}

export async function unbanAdminUser(
  adminUserId: string,
  request: AdminUnbanRequest,
  client = createSupabaseAdminClient(),
): Promise<AdminBanResult> {
  const { data, error } = await client.rpc('admin_unban_user', {
    p_admin_user_id: adminUserId,
    p_target_user_id: request.targetUserId,
    p_reason: request.reason,
  });

  if (error) {
    return { ok: false, error: 'UNBAN_FAILED' };
  }

  const result = parseUnbanRpcResult(data);

  if (!result.ok) {
    return result;
  }

  return {
    ok: true,
    targetUserId: result.targetUserId,
    status: { state: 'active' },
  };
}

export async function assertUserIsNotBanned(userId: string): Promise<void> {
  const status = await getUserBanStatus(userId);

  if (status.state === 'permanent') {
    throw new UserBannedError(status);
  }

  if (status.state === 'temporary') {
    throw new UserBannedError(status);
  }
}

export class UserBannedError extends Error {
  readonly status: AdminUserBanStatus;

  constructor(status: AdminUserBanStatus) {
    super(formatBanMessage(status));
    this.name = 'UserBannedError';
    this.status = status;
  }
}

export function formatBanMessage(status: AdminUserBanStatus): string {
  if (status.state === 'temporary') {
    return appendBanReason(
      `Sie sind bis zum ${new Date(status.bannedUntil).toLocaleString('de-DE')} gesperrt.`,
      status.reason,
    );
  }

  if (status.state === 'permanent') {
    return appendBanReason('Sie sind dauerhaft gesperrt.', status.reason);
  }

  return '';
}

function appendBanReason(message: string, reason: string): string {
  const trimmedReason = reason.trim();

  return trimmedReason ? `${message} Grund: ${trimmedReason}` : message;
}

function parseBanRpcResult(value: unknown):
  | Readonly<{
      ok: true;
      targetUserId: string;
      isPermanent: boolean;
      bannedUntil: string | null;
      reason: string;
    }>
  | Readonly<{ ok: false; error: AdminBanFailureCode }> {
  if (!isRecord(value)) {
    return { ok: false, error: 'BAN_FAILED' };
  }

  if (value.ok === false) {
    return { ok: false, error: parseBanError(value.error, 'BAN_FAILED') };
  }

  if (
    value.ok === true &&
    typeof value.targetUserId === 'string' &&
    typeof value.isPermanent === 'boolean' &&
    (typeof value.bannedUntil === 'string' || value.bannedUntil === null) &&
    typeof value.reason === 'string'
  ) {
    return {
      ok: true,
      targetUserId: value.targetUserId,
      isPermanent: value.isPermanent,
      bannedUntil: value.bannedUntil,
      reason: value.reason,
    };
  }

  return { ok: false, error: 'BAN_FAILED' };
}

function parseUnbanRpcResult(value: unknown):
  | Readonly<{ ok: true; targetUserId: string }>
  | Readonly<{ ok: false; error: AdminBanFailureCode }> {
  if (!isRecord(value)) {
    return { ok: false, error: 'UNBAN_FAILED' };
  }

  if (value.ok === false) {
    return { ok: false, error: parseBanError(value.error, 'UNBAN_FAILED') };
  }

  if (value.ok === true && typeof value.targetUserId === 'string') {
    return { ok: true, targetUserId: value.targetUserId };
  }

  return { ok: false, error: 'UNBAN_FAILED' };
}

function parseBanError(error: unknown, fallback: AdminBanFailureCode): AdminBanFailureCode {
  return typeof error === 'string' && isBanFailureCode(error) ? error : fallback;
}

function isBanFailureCode(error: string): error is AdminBanFailureCode {
  return (
    error === 'INVALID_REQUEST' ||
    error === 'ADMIN_NOT_FOUND' ||
    error === 'USER_NOT_FOUND' ||
    error === 'SELF_BAN_NOT_ALLOWED' ||
    error === 'BAN_FAILED' ||
    error === 'UNBAN_FAILED'
  );
}

function mapActiveBanRow(row: BanRow, now: number): AdminUserBanStatus {
  if (row.is_permanent) {
    return { state: 'permanent', reason: row.reason };
  }

  if (row.banned_until && Date.parse(row.banned_until) > now) {
    return { state: 'temporary', bannedUntil: row.banned_until, reason: row.reason };
  }

  return { state: 'active' };
}

function mapBanAuditRow(row: BanAuditRow): AdminUserBanAuditEntry {
  return {
    id: row.id,
    adminUserId: row.admin_user_id,
    targetUserId: row.target_user_id,
    action: row.action === 'unban' ? 'unban' : 'ban',
    bannedUntil: row.banned_until,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

function parseBanRows(rows: BanRow[] | null): BanRow[] {
  return (rows ?? []).filter((row) => typeof row.target_user_id === 'string');
}

function parseBanAuditRows(rows: BanAuditRow[] | null): BanAuditRow[] {
  return (rows ?? []).filter((row) => typeof row.target_user_id === 'string');
}

function isValidReason(reason: string): boolean {
  return reason.length >= 3 && reason.length <= maxReasonLength;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
