import type { ShopPurchaseAuthInput } from './shop-purchase-auth';

export type ShopPurchaseSessionContext =
  | Readonly<{ kind: 'anonymous' }>
  | Readonly<{ kind: 'guest'; guestId?: string }>
  | Readonly<{ kind: 'user'; userId: string }>;

/**
 * Pure mapping boundary for an already resolved server-side session context.
 *
 * Real session resolution must happen server-side. Service-role credentials
 * must never enter browser code. This module must not query or write a
 * database, read requests or cookies, or execute purchases.
 */
export function mapShopPurchaseSessionToAuthInput(
  session: ShopPurchaseSessionContext,
): ShopPurchaseAuthInput {
  switch (session.kind) {
    case 'anonymous':
      return { kind: 'anonymous' };
    case 'guest':
      return { kind: 'guest', guestId: session.guestId };
    case 'user': {
      const userId = session.userId.trim();

      return userId.length > 0 ? { kind: 'user', userId } : { kind: 'anonymous' };
    }
  }
}
