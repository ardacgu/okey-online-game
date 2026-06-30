export type ShopPurchaseAuthInput =
  | Readonly<{ kind: 'anonymous' }>
  | Readonly<{ kind: 'guest'; guestId?: string }>
  | Readonly<{ kind: 'user'; userId: string }>;

export type ShopPurchaseUserViewer = Readonly<{
  kind: 'user';
  userId: string;
}>;

export type ShopPurchaseActor =
  | Readonly<{ ok: false; error: 'UNAUTHENTICATED' }>
  | Readonly<{ ok: false; error: 'GUEST_NOT_ALLOWED' }>
  | Readonly<{ ok: true; viewer: ShopPurchaseUserViewer }>;

export function resolveShopPurchaseActor(input: ShopPurchaseAuthInput): ShopPurchaseActor {
  switch (input.kind) {
    case 'anonymous':
      return { ok: false, error: 'UNAUTHENTICATED' };
    case 'guest':
      return { ok: false, error: 'GUEST_NOT_ALLOWED' };
    case 'user': {
      const userId = input.userId.trim();

      if (userId.length === 0) {
        return { ok: false, error: 'UNAUTHENTICATED' };
      }

      return { ok: true, viewer: { kind: 'user', userId } };
    }
  }
}
