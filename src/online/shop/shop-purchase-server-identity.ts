import type { ShopPurchaseSessionSnapshot } from './shop-purchase-session-resolver';

export type ShopPurchaseServerIdentitySnapshot =
  | Readonly<{ kind: 'none' }>
  | Readonly<{
      kind: 'identity';
      userId: string;
      isAnonymous: boolean;
      guestId?: string;
    }>;

/**
 * Maps only an identity that was already determined on the server.
 * Anonymous Supabase users must remain guests and may never become buyers.
 *
 * Real session discovery is connected separately later. This module must not
 * expose service-role credentials to browser code, permit client wallet or
 * inventory writes, or execute purchases.
 */
export function mapServerIdentityToPurchaseSessionSnapshot(
  identity: ShopPurchaseServerIdentitySnapshot,
): ShopPurchaseSessionSnapshot {
  if (identity.kind === 'none') {
    return { kind: 'anonymous' };
  }

  const userId = identity.userId.trim();

  if (userId.length === 0) {
    return { kind: 'anonymous' };
  }

  if (identity.isAnonymous) {
    const guestId = identity.guestId?.trim();

    return guestId ? { kind: 'guest', guestId } : { kind: 'guest' };
  }

  return { kind: 'authenticated', userId };
}
