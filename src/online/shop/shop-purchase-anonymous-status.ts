export type ShopPurchaseSupabaseUserSnapshot =
  | Readonly<{
      id?: string | null;
      is_anonymous?: boolean | null;
    }>
  | null
  | undefined;

export type ShopPurchaseAnonymousStatusFailureReason =
  | 'NO_USER'
  | 'EMPTY_USER_ID'
  | 'UNKNOWN_ANONYMOUS_STATUS';

export type ShopPurchaseAnonymousStatus =
  | Readonly<{ ok: true; userId: string; isAnonymous: boolean }>
  | Readonly<{ ok: false; reason: ShopPurchaseAnonymousStatusFailureReason }>;

/**
 * Resolves only an already supplied auth-user snapshot. Missing anonymous
 * status fails closed and must never be interpreted as a purchase-capable
 * user. This function reads no session, cookie, request, or remote data.
 */
export function resolveShopPurchaseAnonymousStatus(
  user: ShopPurchaseSupabaseUserSnapshot,
): ShopPurchaseAnonymousStatus {
  if (!user) {
    return { ok: false, reason: 'NO_USER' };
  }

  const userId = typeof user.id === 'string' ? user.id.trim() : '';

  if (!userId) {
    return { ok: false, reason: 'EMPTY_USER_ID' };
  }

  if (typeof user.is_anonymous !== 'boolean') {
    return { ok: false, reason: 'UNKNOWN_ANONYMOUS_STATUS' };
  }

  return { ok: true, userId, isAnonymous: user.is_anonymous };
}

/**
 * Returns a status for the existing project identity only when both trusted
 * snapshots identify the same user. A mismatch or invalid snapshot fails
 * closed so it cannot authorize a purchase.
 */
export function getShopPurchaseAnonymousStatusForIdentity(
  user: ShopPurchaseSupabaseUserSnapshot,
  existingUserId: string,
): boolean | null {
  const status = resolveShopPurchaseAnonymousStatus(user);
  const normalizedExistingUserId = existingUserId.trim();

  if (!status.ok || !normalizedExistingUserId || status.userId !== normalizedExistingUserId) {
    return null;
  }

  return status.isAnonymous;
}
