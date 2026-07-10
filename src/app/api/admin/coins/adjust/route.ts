import { adminErrorResponse, readAdminJson } from '@/admin/server/admin-api';
import { requireAdminIdentity } from '@/admin/server/admin-auth';
import { adjustAdminCoins, validateAdminCoinAdjustmentRequest } from '@/admin/server/admin-coin-service';

export async function POST(request: Request): Promise<Response> {
  try {
    const admin = await requireAdminIdentity();
    const adjustmentRequest = validateAdminCoinAdjustmentRequest(await readAdminJson(request));

    if (!adjustmentRequest) {
      return Response.json(
        {
          ok: false,
          error: {
            code: 'INVALID_REQUEST',
            message: 'Bitte Zielspieler, Betrag und Grund prüfen.',
          },
        },
        { status: 400 },
      );
    }

    const result = await adjustAdminCoins(admin.userId, adjustmentRequest);

    if (!result.ok) {
      return Response.json(
        {
          ok: false,
          error: {
            code: result.error,
            message: messageForAdjustmentError(result.error),
          },
          ...(typeof result.coinBalance === 'number' ? { coinBalance: result.coinBalance } : {}),
        },
        { status: statusForAdjustmentError(result.error) },
      );
    }

    return Response.json({ ok: true, adjustment: result });
  } catch (error) {
    return adminErrorResponse(error);
  }
}

function statusForAdjustmentError(error: string): number {
  switch (error) {
    case 'INVALID_REQUEST':
      return 400;
    case 'USER_NOT_FOUND':
    case 'ADMIN_NOT_FOUND':
      return 404;
    case 'NEGATIVE_BALANCE':
      return 409;
    default:
      return 500;
  }
}

function messageForAdjustmentError(error: string): string {
  switch (error) {
    case 'USER_NOT_FOUND':
      return 'Der Spieler wurde nicht gefunden.';
    case 'ADMIN_NOT_FOUND':
      return 'Das Admin-Profil wurde nicht gefunden.';
    case 'NEGATIVE_BALANCE':
      return 'Der Coin-Stand darf nicht negativ werden.';
    case 'INVALID_REQUEST':
      return 'Bitte Zielspieler, Betrag und Grund prüfen.';
    default:
      return 'Coins konnten nicht angepasst werden.';
  }
}
